"""Our own .msg reader: subject, sender and sent time out of an OLE compound file, and every
broken file refused with ValueError, fast."""
import struct
import time
import tracemalloc
import unittest
from datetime import datetime, timedelta, timezone

from msg_fixture import DELIVERY, SUBMIT, compound_file, properties, sample_msg, shared_chain_msg
from paradigm.files.msg_reader import read_msg

UTC = timezone.utc
SENT = datetime(2026, 11, 20, 14, 30, 5, tzinfo=UTC)


class MsgReaderTest(unittest.TestCase):
    def test_a_unicode_message(self) -> None:
        info = read_msg(sample_msg(subject="Northwind – Q4 résumé ✉", sent=SENT), tz=UTC)
        self.assertEqual(info.subject, "Northwind – Q4 résumé ✉")
        self.assertEqual(info.sender, "Pat Northwind")
        self.assertEqual(info.sender_email, "pat@northwind.example")
        self.assertEqual(info.sent_at, "2026-11-20T14:30:05")

    def test_an_8_bit_message(self) -> None:
        info = read_msg(sample_msg(subject="Acme café order", unicode=False, sent=SENT), tz=UTC)
        self.assertEqual(info.subject, "Acme café order")
        self.assertEqual(info.sender, "Pat Northwind")

    def test_the_sent_time_is_given_in_the_zone_asked(self) -> None:
        five_east = timezone(timedelta(hours=5))
        self.assertEqual(read_msg(sample_msg(sent=SENT), tz=five_east).sent_at, "2026-11-20T19:30:05")
        # No zone given: this computer's.
        self.assertEqual(read_msg(sample_msg(sent=SENT)).sent_at,
                         SENT.astimezone().replace(tzinfo=None).isoformat(timespec="seconds"))

    def test_the_delivery_time_stands_in_for_the_submit_time(self) -> None:
        delivered = SENT + timedelta(minutes=3)
        self.assertEqual(read_msg(sample_msg(delivered=delivered), tz=UTC).sent_at, "2026-11-20T14:33:05")
        both = read_msg(sample_msg(sent=SENT, delivered=delivered), tz=UTC)
        self.assertEqual(both.sent_at, "2026-11-20T14:30:05")
        self.assertIsNone(read_msg(sample_msg(), tz=UTC).sent_at)

    def test_the_smtp_address_comes_first_then_the_email_address(self) -> None:
        streams = {"__substg1.0_0037001F": "Hi".encode("utf-16-le"),
                   "__substg1.0_0C1F001F": "old@acme.example".encode("utf-16-le")}
        self.assertEqual(read_msg(compound_file(streams)).sender_email, "old@acme.example")
        streams["__substg1.0_5D01001F"] = "pat@acme.example".encode("utf-16-le")
        self.assertEqual(read_msg(compound_file(streams)).sender_email, "pat@acme.example")
        self.assertEqual(read_msg(compound_file(streams)).sender, "")

    def test_large_streams_on_the_main_fat(self) -> None:
        # Over 4096 bytes: the subject and the properties are on the main FAT, not the mini stream.
        long_subject = "Acme quarterly review " * 200
        data = sample_msg(subject=long_subject, sent=SENT, padding_entries=400)
        self.assertGreater(len(properties({SUBMIT: SENT}, 400)), 4096)
        info = read_msg(data, tz=UTC)
        self.assertEqual(info.subject, long_subject.strip())
        self.assertEqual(info.sent_at, "2026-11-20T14:30:05")

    def test_a_message_of_many_fat_sectors(self) -> None:
        big = {"__substg1.0_0037001F": "Big".encode("utf-16-le"), "__substg1.0_1000001F": b"x" * 200_000,
               "__properties_version1.0": properties({DELIVERY: SENT})}
        self.assertEqual(read_msg(compound_file(big), tz=UTC).sent_at, "2026-11-20T14:30:05")

    def test_refused_files(self) -> None:
        good = sample_msg(sent=SENT)
        cases = {
            "empty": b"",
            "a png": b"\x89PNG\r\n\x1a\n" + b"\x00" * 600,
            "text": b"Subject: hi\r\n" * 100,
            "only a header": good[:512],
            "truncated": good[:len(good) // 2],
            "no subject stream": sample_msg(with_subject=False, sent=SENT),
        }
        for label, data in cases.items():
            with self.subTest(label):
                with self.assertRaises(ValueError):
                    read_msg(data)

    def test_broken_chains_are_refused_fast(self) -> None:
        name = "__substg1.0_0037001F"
        streams = {name: b"y\x00" * 25_000, "__substg1.0_1000001F": b"z" * 5_000}

        def loop(fat, starts):
            fat[starts[name] + 5] = starts[name]

        def out_of_range(fat, starts):
            fat[starts[name] + 5] = 0x00FFFFFF

        def ends_early(fat, starts):
            fat[starts[name] + 5] = 0xFFFFFFFE

        def mini_loop(mini_fat, starts):
            first = starts["__substg1.0_0037001F"]
            mini_fat[first] = first

        cases = {"loop": compound_file(streams, fat_patch=loop),
                 "out of range": compound_file(streams, fat_patch=out_of_range),
                 "ends early": compound_file(streams, fat_patch=ends_early),
                 "mini loop": compound_file({"__substg1.0_0037001F": b"a\x00" * 100}, mini_fat_patch=mini_loop)}
        for label, data in cases.items():
            with self.subTest(label):
                started = time.monotonic()
                with self.assertRaises(ValueError):
                    read_msg(data)
                self.assertLess(time.monotonic() - started, 1.0)

    def test_a_looping_directory_tree_is_refused(self) -> None:
        data = bytearray(sample_msg(sent=SENT))
        directory_start = struct.unpack_from("<I", data, 0x30)[0]
        entry_one = (directory_start + 1) * 512 + 128
        # Entry 1's right sibling points back at itself.
        struct.pack_into("<I", data, entry_one + 72, 1)
        with self.assertRaises(ValueError):
            read_msg(bytes(data))

    def test_a_header_claiming_huge_counts_is_refused(self) -> None:
        data = bytearray(sample_msg(sent=SENT))
        struct.pack_into("<I", data, 0x2C, 0x7FFFFFFF)
        with self.assertRaises(ValueError):
            read_msg(bytes(data))
        data = bytearray(sample_msg(sent=SENT))
        struct.pack_into("<II", data, 0x44, 0, 0x7FFFFFFF)
        with self.assertRaises(ValueError):
            read_msg(bytes(data))



WANTED = ["__substg1.0_{}{}".format(tag, kind) for tag in ("0037", "0C1A", "5D01", "0C1F")
          for kind in ("001F", "001E")] + ["__properties_version1.0"]
ENTRIES = 19_998  # with the root and the subject: 20,000 directory entries


class CraftedMsgTest(unittest.TestCase):
    """SEC-013: thousands of directory entries sharing one big chain are refused or read once
    each, fast and in bounded memory, never copied per entry."""

    def measure(self, data: bytes):
        tracemalloc.start()
        started = time.monotonic()
        try:
            try:
                outcome = read_msg(data)
            except ValueError as refused:
                outcome = refused
            _, peak = tracemalloc.get_traced_memory()
        finally:
            tracemalloc.stop()
        self.assertLess(time.monotonic() - started, 5.0)
        # Before the cap this was about 20 GB: one copy of the chain per entry.
        self.assertLess(peak, 6 * len(data))
        return outcome

    def test_entries_naming_streams_the_reader_uses_are_refused(self) -> None:
        names = [WANTED[index % len(WANTED)] for index in range(ENTRIES)]
        self.assertIsInstance(self.measure(shared_chain_msg(names)), ValueError)

    def test_entries_naming_one_stream_keep_its_first(self) -> None:
        info = self.measure(shared_chain_msg(["__substg1.0_0037001F"] * ENTRIES))
        self.assertEqual(info.subject, "x" * 500_000)

    def test_entries_naming_other_streams_are_not_read(self) -> None:
        names = ["__substg1.0_{:04X}001F".format(0x1000 + index % 0x1000) for index in range(ENTRIES)]
        info = self.measure(shared_chain_msg(names))
        self.assertEqual((info.sender, info.sender_email), ("", ""))

    def test_a_real_shaped_message_with_streams_it_does_not_use(self) -> None:
        # A body, an HTML body and an attachment-sized stream beside the ones read; a broken
        # chain in one the reader doesn't use is no longer its business.
        body = "__substg1.0_1000001F"

        def break_body(fat, starts):
            fat[starts[body] + 3] = starts[body]

        streams = {"__substg1.0_0037001F": "Acme budget".encode("utf-16-le"),
                   "__substg1.0_0C1A001E": "Pat Northwind".encode("cp1252"),
                   "__substg1.0_5D01001F": "pat@northwind.example".encode("utf-16-le"),
                   body: "Hello ".encode("utf-16-le") * 2_000,
                   "__substg1.0_10130102": b"<p>Hello</p>" * 1_000,
                   "__properties_version1.0": properties({SUBMIT: SENT})}
        for patch in (None, break_body):
            with self.subTest(broken_body=patch is not None):
                info = read_msg(compound_file(streams, fat_patch=patch), tz=UTC)
                self.assertEqual((info.subject, info.sender, info.sender_email, info.sent_at),
                                 ("Acme budget", "Pat Northwind", "pat@northwind.example", "2026-11-20T14:30:05"))


if __name__ == "__main__":
    unittest.main()
