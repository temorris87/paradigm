// The Week page, in the main window (&week): the calendar, the timesheet, the on-call rota and
// what was worked on as one page with Plan / Timesheet / On call / Worked On (the timesheet's
// settings are on the Settings page, settings/settings-page.js). It owns the week shown
// (‹ This Week › first in its bar so they never move, then the range; the keys [ ] t), the
// switch, the week's totals in its bar (focus planned, meetings, free),
// who is on call that week (on every tab; a click opens On call). The calendar
// (calendar/calendar-page.js), the timesheet (timesheet/time-page.js), the rota
// (oncall/oncall-page.js) and Worked On (week/worked-page.js) draw the rest.
//
//   const page = new WeekPage({ root, bar, plan, time, oncall, worked, today, onView });
//     plan, time, oncall, worked: the bodies; onView(view): a tab came up (the key-hint bar
//     follows it)
//   page.hold(calendar, timesheet, onCallPage, workedPage)
//   page.show(view?)    view: "plan" | "timesheet" | "oncall" | "worked" (the last one if none)
//   page.redraw(ctx)    the app drew: its tree and rota (ctx.onCall) for the bar's On call line;
//                       Worked On fetches its week again (the other window may have saved)
//   page.focus()
//   page.moveWeek(days) days: -7, 7, or 0 (this week)
import { addDays, dateOf, localDay } from "../meetings/meeting-days.js";
import { weekOf } from "../calendar/week-model.js";
import { weekRange } from "../ui/dates.js";
import { hoursText } from "./capacity.js";
import { weekSummary } from "./tray-model.js";
import { barText } from "../oncall/oncall-model.js";

export const WEEK_VIEWS = [
  { key: "plan", label: "Plan", title: "Meetings, blocks and the tasks to plan onto them" },
  { key: "timesheet", label: "Timesheet", title: "The week's hours by time code" },
  { key: "oncall", label: "On Call", title: "Who is on call each week: paste the Excel sheet here" },
  { key: "worked", label: "Worked On", title: "What you worked on, day by day, this week" },
];

export class WeekPage {
  constructor({ root, bar, plan, time, oncall, worked = null, today = () => new Date(), onView = () => {} }) {
    this.root = root;
    this.planBody = plan;
    this.timeBody = time;
    this.onCallBody = oncall;
    this.workedBody = worked;
    this.worked = null;
    this.onCall = null;
    this.ctx = null;
    this.today = today;
    this.onView = onView;
    this.monday = weekOf(localDay(today()));
    this.view = "plan";
    this.calendar = null;
    this.timesheet = null;
    this.bar = this.makeBar(bar);
  }

  /** The pages it holds (made with onMove pointing here). */
  hold(calendar, timesheet, onCall, worked = null) {
    this.calendar = calendar;
    this.timesheet = timesheet;
    this.onCall = onCall;
    this.worked = worked;
  }

  redraw(ctx) {
    this.ctx = ctx;
    this.drawOnCall();
    if (this.view === "oncall") this.onCall?.draw();
    if (this.view === "worked" && this.worked?.shown()) this.worked.draw();
  }

  makeBar(bar) {
    const make = (text, title, onClick, className = "cal-button") => {
      const node = element("button", className, text);
      Object.assign(node, { type: "button", title });
      node.addEventListener("click", onClick);
      return node;
    };
    const range = element("h1", "week-bar__range");
    const switcher = element("div", "segmented week-bar__views");
    switcher.setAttribute("role", "tablist");
    const tabs = WEEK_VIEWS.map((view) => {
      // A tab's keys listen on its body, so a click on the tab moves the focus there.
      const tab = make(view.label, view.title, () => {
        this.show(view.key);
        this.focus();
      }, "segmented__item");
      tab.setAttribute("role", "tab");
      tab.dataset.view = view.key;
      return tab;
    });
    switcher.append(...tabs);
    const summary = element("p", "week-bar__summary");
    const onCall = make("", "Who is on call this week", () => this.show("oncall"), "week-bar__oncall");
    onCall.hidden = true;
    // The buttons first, at the bar's edge: the range's width changes with the week, and they
    // must stay under the pointer for click after click. The range has a fixed width (week.css).
    bar.replaceChildren(make("‹", "The week before ([)", () => this.moveWeek(-7), "cal-button week-bar__move"),
      make("This Week", "This week (t)", () => this.moveWeek(0), "cal-button week-bar__move"),
      make("›", "The week after (])", () => this.moveWeek(7), "cal-button week-bar__move"),
      range, switcher, summary, onCall);
    return { range, tabs, summary, onCall };
  }

  show(view = this.view) {
    this.view = view;
    const plan = view === "plan";
    const onCall = view === "oncall";
    const worked = view === "worked";
    this.planBody.hidden = !plan;
    this.timeBody.hidden = plan || onCall || worked;
    this.onCallBody.hidden = !onCall;
    if (this.workedBody) this.workedBody.hidden = !worked;
    for (const tab of this.bar.tabs) tab.setAttribute("aria-selected", String(tab.dataset.view === view));
    this.bar.summary.hidden = !plan;
    this.drawRange();
    if (plan) this.calendar.show();
    else if (onCall) {
      this.onCall.show();
      this.onCall.focus();
    } else if (worked) {
      this.worked.show();
      this.worked.focus();
    }
    else this.timesheet.show();
    this.onView(view);
  }

  moveWeek(days) {
    this.monday = days === 0 ? weekOf(localDay(this.today())) : localDay(addDays(dateOf(this.monday), days));
    this.calendar.setMonday(this.monday);
    this.timesheet.setMonday(this.monday);
    this.onCall?.setMonday(this.monday);
    this.worked?.setMonday(this.monday);
    this.drawRange();
  }

  drawRange() {
    this.bar.range.textContent = weekRange(this.monday, localDay(this.today()));
    this.drawOnCall();
  }

  /** Who is on call the week shown, from the app's rota. */
  drawOnCall() {
    const { text, title } = this.ctx?.onCall ? barText(this.ctx.tree, this.ctx.onCall.of(this.monday)) : { text: "" };
    this.bar.onCall.hidden = !text;
    this.bar.onCall.textContent = text;
    this.bar.onCall.title = text ? `${title}\n(On call: the whole rota)` : "";
  }

  /** The calendar drew: the week's totals in the bar. */
  drawSummary() {
    const calendar = this.calendar;
    if (!calendar) return;
    const total = weekSummary(calendar.data, calendar.days(), calendar.settings);
    const part = (label, value, tone) => {
      const span = element("span", "week-bar__part", `${label} `);
      span.append(element("strong", `week-bar__value week-bar__value--${tone}`, hoursText(value)));
      return span;
    };
    this.bar.summary.replaceChildren(part("Focus planned", total.focusMin, "focus"), " · ", part("meetings", total.meetingMin, "meetings"),
      " · ", part("free", total.freeMin, "free"));
  }

  focus() {
    // On call takes its keys and Ctrl-V where the focus is: on its own body.
    if (this.view === "oncall") this.onCall.focus();
    // Worked On's keys listen on its own body too.
    else if (this.view === "worked" && this.worked) this.worked.focus();
    // The calendar's keys ([ ] t, s) listen on its own body, so Plan starts there.
    else if (this.view === "plan") this.calendar.focus();
    // So do the timesheet's ([ ] t, c): on .week-time, inside this page's root.
    else if (this.timesheet) this.timesheet.focus();
    else this.root.focus({ preventScroll: true });
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
