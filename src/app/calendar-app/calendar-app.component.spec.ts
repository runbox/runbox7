// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2021 Runbox Solutions AS (runbox.com).
//
// This file is part of Runbox 7.
//
// Runbox 7 is free software: You can redistribute it and/or modify it
// under the terms of the GNU General Public License as published by the
// Free Software Foundation, either version 3 of the License, or (at your
// option) any later version.
//
// Runbox 7 is distributed in the hope that it will be useful, but
// WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
// General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Runbox 7. If not, see <https://www.gnu.org/licenses/>.
// ---------- END RUNBOX LICENSE ----------

import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { CalendarAppComponent } from './calendar-app.component';
import { CalendarAppModule } from './calendar-app.module';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RMMAuthGuardService } from '../rmmapi/rmmauthguard.service';
import { RunboxWebmailAPI } from '../rmmapi/rbwebmail';
import { LogoutService } from '../login/logout.service';
import { MobileQueryService } from '../mobile-query.service';
import { StorageService } from '../storage.service';
import { SearchService } from '../xapian/searchservice';
import { UsageReportsService } from '../common/usage-reports.service';
import { PreferencesService } from '../common/preferences.service';
import { RouterTestingModule } from '@angular/router/testing';
import { take } from 'rxjs/operators';
import { of, Observable, ReplaySubject } from 'rxjs';
import { MatLegacySnackBar as MatSnackBar } from '@angular/material/legacy-snack-bar';
import { RunboxCalendar } from './runbox-calendar';
import { RunboxCalendarEvent } from './runbox-calendar-event';
import { MatIcon } from '@angular/material/icon';
import { MatIconTestingModule } from '@angular/material/icon/testing';
import moment from 'moment';
import ICAL from 'ical.js';
import { RunboxCalendarView } from './runbox-calendar-view';

describe('CalendarAppComponent', () => {
    let component: CalendarAppComponent;
    let fixture: ComponentFixture<CalendarAppComponent>;

    // jCal spec: https://tools.ietf.org/html/rfc7265
    const simpleEvents = [
        {'id': 'test-calendar/event0',
         'ical': new ICAL.Component(['vcalendar', [], [ [ 'vevent', [
             [ 'dtstart', {}, 'date-time', moment().toISOString() ],
             [ 'dtend',   {}, 'date-time', moment().add(1, 'hour').toISOString() ],
            [ 'summary', {}, 'text',      'Test Event #0'        ],
         ]]]]).toString(),
         'calendar': 'test-calendar',
        },
        {'id': 'test-calendar/event1',
         'ical': new ICAL.Component(['vcalendar', [], [ [ 'vevent', [
             [ 'dtstart', {}, 'date-time', moment().date(15).add(1, 'month').add(1, 'day').add(2, 'hour').toISOString() ],
             [ 'dtend', {}, 'date-time', moment().date(15).add(1, 'month').add(1, 'day').add(3, 'hour').toISOString() ],
            [ 'summary', {}, 'text',      'Event #1, next month' ],
         ]]]]).toString(),
         'calendar': 'test-calendar',
        }
    ];

    const recurringEvents = [
        { 'id': 'test-calendar/recurring',
          'ical': new ICAL.Component(['vcalendar', [], [ [ 'vevent', [
            [ 'dtstart', {}, 'date-time', moment().date(15).toISOString() ],
              [ 'dtend', {}, 'date-time', moment().add(1, 'hour').date(15).toISOString() ],
            [ 'summary', {}, 'text',      'Weekly Event #0' ],
            [ 'rrule',   {}, 'recur',     {'freq': 'WEEKLY'}     ],
          ]]]]).toString(),
          'calendar': 'test-calendar',
        }];

    const GH_179_recurring_yearly = [
        { 'id': 'test-calendar/recurring-yearly',
          'ical': new ICAL.Component(['vcalendar', [], [ [ 'vevent', [
            [ 'dtstart', {}, 'date',  moment().date(5).toISOString().split('T')[0] ],
            [ 'dtend',   {}, 'date',  moment().date(6).toISOString().split('T')[0] ],
            [ 'summary', {}, 'text',  'Yearly event' ],
            [ 'rrule',   {}, 'recur',  {'freq': 'YEARLY'}  ],
          ]]]]).toString(),
          'calendar': 'test-calendar',
        }];

    const GH_181_setting_recurrence = [
        {'id': 'test-calendar/not-recurring-yet',
         'ical': new ICAL.Component(['vcalendar', [], [[ 'vevent', [
             [ 'dtstart', {}, 'date-time', moment.utc().date(1).hour(12).minute(34).toISOString() ],
             [ 'dtend',   {}, 'date-time', moment.utc().date(1).hour(13).minute(34).toISOString() ],
             [ 'summary', {}, 'text',      'One-shot event' ],
         ]]]]).toString(),
         'calendar': 'test-calendar',
        }];

    const mockData = {
        calendars: [ new RunboxCalendar({ id: 'test-calendar', displayname: 'Test Calendar', color: 'pink', syncToken: 'testsync' }) ],
        events:    [], // set in test cases
        timezone:
`BEGIN:VCALENDAR
PRODID:-//citadel.org//NONSGML Citadel calendar//EN
VERSION:2.0
BEGIN:VTIMEZONE
TZID:/citadel.org/20210210_1/Europe/Stockholm
LAST-MODIFIED:20210210T123706Z
X-LIC-LOCATION:Europe/Stockholm
X-PROLEPTIC-TZNAME:LMT
BEGIN:STANDARD
TZNAME:SET
TZOFFSETFROM:+011212
TZOFFSETTO:+010014
DTSTART:18790101T000000
END:STANDARD
BEGIN:STANDARD
TZNAME:CET
TZOFFSETFROM:+010014
TZOFFSETTO:+0100
DTSTART:19000101T000000
END:STANDARD
BEGIN:DAYLIGHT
TZNAME:CEST
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
DTSTART:19160514T230000
RDATE:19800406T020000
END:DAYLIGHT
BEGIN:STANDARD
TZNAME:CET
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
DTSTART:19161001T010000
END:STANDARD
BEGIN:STANDARD
TZNAME:CET
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
DTSTART:19800928T030000
RRULE:FREQ=YEARLY;BYMONTH=9;BYDAY=-1SU;UNTIL=19950924T010000Z
END:STANDARD
BEGIN:DAYLIGHT
TZNAME:CEST
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
DTSTART:19810329T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU
END:DAYLIGHT
BEGIN:STANDARD
TZNAME:CET
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
DTSTART:19961027T030000
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
END:STANDARD
END:VTIMEZONE
END:VCALENDAR
`    };

    beforeEach(waitForAsync(() => {
        TestBed.configureTestingModule({
                imports: [
                    NoopAnimationsModule,
                    CalendarAppModule,
                    RouterTestingModule.withRoutes([]),
                    MatIconTestingModule,
                  ],
                providers: [
                    MobileQueryService,
                    StorageService,
                    { provide: PreferencesService, useValue: {
                        preferences: new ReplaySubject<Map<string, any>>(),

                        set(level: string, key: string, entry: any) {
                            this.preferences.pipe(take(1)).subscribe(entries => {
                                entries.set(`${level}:${key}`, entry);
                                this.preferences.next(this.prefs);
                            });
                        },
                    } },
                    { provide: RMMAuthGuardService, useValue: {
                        canActivate:      (_r, _s) => true,
                        canActivateChild: (_r, _s) => true,
                        isLoggedIn:       () => of(true),
                    } },
                    { provide: RunboxWebmailAPI, useValue: {
                        getCalendars:      (): Observable<RunboxCalendar[]> => of(mockData['calendars']),
                        getCalendarEvents: (): Observable<RunboxCalendarEvent[]> => of(mockData['events']),
                        addCalendarEvent:  (e: RunboxCalendarEvent): Observable<any> =>
                            of({ id: 'test-calendar/added2040' }),
                        deleteCalendarEvent: (id: string): Observable<any> => of({}),
                        getVTimezone:      (tzname: string): Observable<string> => of(mockData['timezone']),
                        me:                    of({ uid: 1, timezone: 'Europe/London' }),
                    } },
                    { provide: HttpClient, useValue: {
                    } },
                    { provide: MatSnackBar, useValue: {
                    } },
                    { provide: LogoutService, useValue: {
                    } },
                    { provide: SearchService, useValue: {
                    } },
                    { provide: UsageReportsService, useValue: {
                        report: (_: string) => { }
                    } },
                ],
                declarations: [MatIcon],
            }).compileComponents();
    }));

    beforeEach(() => {
        localStorage.clear();
        fixture = TestBed.createComponent(CalendarAppComponent);
        component = fixture.componentInstance;
    });

    it('should display calendars', () => {
        expect(component).toBeTruthy();
        component.calendarservice.syncCaldav();
        fixture.detectChanges();

        expect(component.calendars[0]).toBeDefined();

        const calendar = fixture.debugElement.nativeElement.querySelector('.calendarListItem');
        expect(calendar).toBeDefined();
        expect(calendar.innerText).toContain('Test Calendar', 'test calendar is displayed on the list');

        const icon = calendar.querySelector('.calendarColorLabel', 'test calendar has a correct icon colour');
        expect(icon.style.color).toBe('pink');
    });

    it('should use a short title in mobile day view', () => {
        component.mobileQuery.matches = true;
        component.viewDate = new Date(2020, 4, 23);
        component.setView(RunboxCalendarView.Day);

        fixture.detectChanges();

        const title = fixture.debugElement.nativeElement.querySelector('.calendarTitle');

        expect(component.mobileCalendarTitle).toBe('Sat, May 23, 2020');
        expect(title.innerText.trim()).toBe('Sat, May 23, 2020');
    });

    it('should display events', () => {
        mockData['events'] = simpleEvents;
        component.calendarservice.syncCaldav(true);
        fixture.detectChanges();

        // if we run this at the end of the month, it might be 1, else
        // generally 2!
        expect(component.events.length).toBeGreaterThan(0);

        fixture.detectChanges();

        const events = fixture.debugElement.nativeElement.querySelectorAll('button.calendarMonthDayEvent');
        expect(events.length).toBe(1, 'only events from this month should be displayed');

        const event = events[0];
        expect(event.innerText).toContain('Test Event #0', 'test event is displayed in the month view');
    });

    it('should be possible to hide calendars', () => {
        mockData['events'] = simpleEvents;
        component.calendarservice.syncCaldav(true);
        fixture.detectChanges();

        let events = fixture.debugElement.nativeElement.querySelectorAll('button.calendarMonthDayEvent');
        expect(events[0].innerText).toContain('Test Event #0', 'test event is displayed in the month view');

        fixture.debugElement.nativeElement.querySelector('button.calendarToggleButton').click();
        fixture.detectChanges();
        events = fixture.debugElement.nativeElement.querySelectorAll('button.calendarMonthDayEvent');
        expect(events.length).toBe(0, 'events are gone from the screen');

        fixture.debugElement.nativeElement.querySelector('button.calendarToggleButton').click();
        fixture.detectChanges();
        events = fixture.debugElement.nativeElement.querySelectorAll('button.calendarMonthDayEvent');
        expect(events.length).toBe(1, 'events are back on the screen');
    });

    it('should display recurring events', () => {
        mockData['events'] = recurringEvents;
        component.calendarservice.syncCaldav(true);

        fixture.detectChanges();

        const shownEventsCount = component.shown_events.length;
        expect(shownEventsCount).toBeGreaterThan(3, 'at least 4 events should appear');

        fixture.debugElement.nativeElement.querySelector('button#nextPeriodButton').click();
        fixture.detectChanges();
        fixture.debugElement.nativeElement.querySelector('button#previousPeriodButton').click();
        fixture.detectChanges();
        expect(component.shown_events.length).toBe(shownEventsCount, 'same number of events shown after cycling through months');
    });

    it('should not display yearly events as longer than they are (GH-179)', () => {
        mockData['events'] = GH_179_recurring_yearly;
        component.calendarservice.syncCaldav(true);
        fixture.detectChanges();

        const events = fixture.debugElement.nativeElement.querySelectorAll('button.calendarMonthDayEvent');
        expect(events.length).toBe(1, 'only one calendar cell should be full');
    });

    it('should not break event start date when setting recurrence (GH-181)', () => {
        mockData['events'] = GH_181_setting_recurrence;
        component.calendarservice.syncCaldav(true);
        fixture.detectChanges();

        let events = fixture.debugElement.nativeElement.querySelectorAll('button.calendarMonthDayEvent');
        expect(events.length).toBe(1, 'only one event should be displayed');

        component.events[0].recurringFrequency = 'WEEKLY';
        component.calendarservice.updateEventList();
        fixture.detectChanges();

        events = fixture.debugElement.nativeElement.querySelectorAll('button.calendarMonthDayEvent');
        expect(component.shown_events.length).toBeGreaterThan(2, 'more events should be displayed now');
        const first_occurence = component.shown_events[0].start;
        expect(first_occurence.getDate()).toBe(1, 'day matches');
        expect(first_occurence.getHours()).toBe(12, 'hour matches');
        expect(first_occurence.getMinutes()).toBe(34, 'minute matches');
    });

    // GH-2040: after a manual synchronize, the events of the month currently displayed must
    // still be generated, even when that month is not close to today (e.g. January 2027).
    it('should keep recurring events visible in a future month after synchronizing (GH-2040)', () => {
        jasmine.clock().install();
        try {
            jasmine.clock().mockDate(new Date(2026, 10, 30, 12, 0, 0));
            mockData['events'] = [{ 'id': 'test-calendar/recurring2040',
              'ical': 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20261207T100000\r\nDTEND:20261207T110000\r\n' +
                  'SUMMARY:Weekly GH-2040\r\nRRULE:FREQ=WEEKLY\r\nEND:VEVENT\r\nEND:VCALENDAR',
              'calendar': 'test-calendar' }];
            component.calendarservice.syncCaldav(true);
            component.viewDate = new Date(2027, 0, 15);
            fixture.detectChanges();

            const januaryOccurrences = () => fixture.debugElement.nativeElement
                .querySelectorAll('button.calendarMonthDayEvent').length;
            const before = januaryOccurrences();
            expect(before).toBeGreaterThan(1, 'recurring events are shown on the January 2027 page');

            component.calendarservice.syncCaldav(true);
            fixture.detectChanges();
            expect(januaryOccurrences()).toBe(before,
                'synchronizing keeps the same recurring events visible on the January 2027 page');
        } finally {
            jasmine.clock().uninstall();
        }
    });

    it('should keep a non-recurring event visible in a future month after synchronizing (GH-2040)', () => {
        jasmine.clock().install();
        try {
            jasmine.clock().mockDate(new Date(2026, 10, 30, 12, 0, 0));
            mockData['events'] = [{ 'id': 'test-calendar/single2040',
              'ical': 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20270120T100000\r\nDTEND:20270120T110000\r\n' +
                  'SUMMARY:Single GH-2040\r\nEND:VEVENT\r\nEND:VCALENDAR',
              'calendar': 'test-calendar' }];
            component.calendarservice.syncCaldav(true);
            component.viewDate = new Date(2027, 0, 15);
            fixture.detectChanges();

            const shown = () => Array.from<HTMLElement>(fixture.debugElement.nativeElement
                .querySelectorAll('button.calendarMonthDayEvent'))
                .filter((e: HTMLElement) => e.textContent.includes('Single GH-2040')).length;
            expect(shown()).toBe(1, 'the single event is shown on the January 2027 page');

            component.calendarservice.syncCaldav(true);
            fixture.detectChanges();
            expect(shown()).toBe(1, 'synchronizing keeps the single event visible on the January 2027 page');
        } finally {
            jasmine.clock().uninstall();
        }
    });

    // GH-2040: Overview lists every upcoming event, so after viewing a month and switching to
    // Overview, synchronizing must not limit the events to that previously displayed month.
    it('should keep a far-future non-recurring event in Overview after synchronizing (GH-2040)', () => {
        jasmine.clock().install();
        try {
            jasmine.clock().mockDate(new Date(2026, 11, 10, 12, 0, 0));
            mockData['events'] = [];
            component.calendarservice.syncCaldav(true);
            fixture.detectChanges();

            // View December 2026 in the month view, then switch to Overview.
            component.viewDate = new Date(2026, 11, 15);
            fixture.detectChanges();
            component.setView(RunboxCalendarView.Overview);
            fixture.detectChanges();

            // An October 2027 event is added while Overview is shown (as addEvent() does).
            const farEvent = { 'id': 'test-calendar/overview2040',
              'ical': 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20271015T100000\r\nDTEND:20271015T110000\r\n' +
                  'SUMMARY:October GH-2040\r\nEND:VEVENT\r\nEND:VCALENDAR',
              'calendar': 'test-calendar' };
            mockData['events'] = [farEvent];
            const vevent = new ICAL.Component(ICAL.parse(farEvent.ical)).getFirstSubcomponent('vevent');
            const icalEvent = new ICAL.Event(vevent);
            component.calendarservice.events.push(new RunboxCalendarEvent(
                farEvent.id, icalEvent, icalEvent.startDate, icalEvent.endDate, 'Europe/London'));
            component.calendarservice.eventSubject.next(component.calendarservice.events);
            fixture.detectChanges();

            const listed = () => Array.from<HTMLElement>(fixture.debugElement.nativeElement
                .querySelectorAll('.upcomingEventCard'))
                .filter((e: HTMLElement) => e.textContent.includes('October GH-2040')).length;
            const generated = () => component.calendarservice.events
                .filter(e => e.title === 'October GH-2040').length;
            expect(listed()).toBe(1, 'the October 2027 event is listed in Overview after it is added');

            component.calendarservice.syncCaldav(true);
            fixture.detectChanges();
            expect(generated()).toBe(1, 'synchronizing in Overview keeps the October 2027 event generated');
            expect(listed()).toBe(1, 'synchronizing in Overview keeps the October 2027 event listed');

            // Switching back to the month view still regenerates the displayed month after a sync.
            component.setView(RunboxCalendarView.Month);
            component.viewDate = new Date(2027, 9, 15);
            fixture.detectChanges();
            component.calendarservice.syncCaldav(true);
            fixture.detectChanges();
            const monthShown = Array.from<HTMLElement>(fixture.debugElement.nativeElement
                .querySelectorAll('button.calendarMonthDayEvent'))
                .filter((e: HTMLElement) => e.textContent.includes('October GH-2040')).length;
            expect(monthShown).toBe(1, 'the October 2027 event is shown on the October 2027 month page after a sync');
        } finally {
            jasmine.clock().uninstall();
        }
    });
    // GH-2040: Overview lists every upcoming event, including those far from the month that was
    // displayed before, so entering Overview must restore events a month-view reload left out.
    it('should list a far-future non-recurring event when switching to Overview after synchronizing (GH-2040)', () => {
        jasmine.clock().install();
        try {
            jasmine.clock().mockDate(new Date(2026, 11, 10, 12, 0, 0));
            mockData['events'] = [{ 'id': 'test-calendar/overview-enter2040',
              'ical': 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20271015T100000\r\nDTEND:20271015T110000\r\n' +
                  'SUMMARY:October enter GH-2040\r\nEND:VEVENT\r\nEND:VCALENDAR',
              'calendar': 'test-calendar' }];
            component.calendarservice.syncCaldav(true);
            component.viewDate = new Date(2026, 11, 15);
            fixture.detectChanges();

            // Synchronize while the December 2026 month view is displayed, then open Overview.
            component.calendarservice.syncCaldav(true);
            fixture.detectChanges();
            component.setView(RunboxCalendarView.Overview);
            fixture.detectChanges();

            const listed = Array.from<HTMLElement>(fixture.debugElement.nativeElement
                .querySelectorAll('.upcomingEventCard'))
                .filter((e: HTMLElement) => e.textContent.includes('October enter GH-2040')).length;
            expect(listed).toBe(1, 'the October 2027 event is listed in Overview after switching from the month view');
        } finally {
            jasmine.clock().uninstall();
        }
    });

    // GH-2040: hiding or showing a calendar in Overview must not bring back the month period
    // displayed before, or the next synchronization drops far-future events from Overview.
    it('should keep a far-future non-recurring event in Overview after toggling a calendar (GH-2040)', () => {
        jasmine.clock().install();
        try {
            jasmine.clock().mockDate(new Date(2026, 11, 10, 12, 0, 0));
            const nearEvent = { 'id': 'test-calendar/overview-toggle-near2040',
              'ical': 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20261215T100000\r\nDTEND:20261215T110000\r\n' +
                  'SUMMARY:December toggle GH-2040\r\nEND:VEVENT\r\nEND:VCALENDAR',
              'calendar': 'test-calendar' };
            mockData['events'] = [nearEvent];
            component.calendarservice.syncCaldav(true);
            component.viewDate = new Date(2026, 11, 15);
            fixture.detectChanges();
            component.setView(RunboxCalendarView.Overview);
            fixture.detectChanges();

            // An October 2027 event is added while Overview is shown (as addEvent() does).
            const farEvent = { 'id': 'test-calendar/overview-toggle2040',
              'ical': 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20271015T100000\r\nDTEND:20271015T110000\r\n' +
                  'SUMMARY:October toggle GH-2040\r\nEND:VEVENT\r\nEND:VCALENDAR',
              'calendar': 'test-calendar' };
            mockData['events'] = [nearEvent, farEvent];
            const vevent = new ICAL.Component(ICAL.parse(farEvent.ical)).getFirstSubcomponent('vevent');
            const icalEvent = new ICAL.Event(vevent);
            component.calendarservice.events.push(new RunboxCalendarEvent(
                farEvent.id, icalEvent, icalEvent.startDate, icalEvent.endDate, 'Europe/London'));
            component.calendarservice.eventSubject.next(component.calendarservice.events);
            fixture.detectChanges();

            const listed = () => Array.from<HTMLElement>(fixture.debugElement.nativeElement
                .querySelectorAll('.upcomingEventCard'))
                .filter((e: HTMLElement) => e.textContent.includes('October toggle GH-2040')).length;
            expect(listed()).toBe(1, 'the October 2027 event is listed in Overview after it is added');

            // Hide and show the calendar again while Overview is displayed.
            const toggle = fixture.debugElement.nativeElement.querySelector('button.calendarToggleButton');
            toggle.click();
            fixture.detectChanges();
            expect(listed()).toBe(0, 'hiding the calendar removes its event from Overview');
            toggle.click();
            fixture.detectChanges();
            expect(listed()).toBe(1, 'showing the calendar again lists its October 2027 event in Overview');

            component.calendarservice.syncCaldav(true);
            fixture.detectChanges();
            expect(listed()).toBe(1, 'synchronizing after toggling keeps the October 2027 event listed in Overview');
        } finally {
            jasmine.clock().uninstall();
        }
    });
    // GH-2040: returning from Overview to a month beyond the default generation horizon must
    // regenerate that month's recurring events, even though the displayed period did not change.
    it('should show recurring events of a future month again after returning from Overview (GH-2040)', () => {
        jasmine.clock().install();
        try {
            jasmine.clock().mockDate(new Date(2026, 11, 10, 12, 0, 0));
            mockData['events'] = [{ 'id': 'test-calendar/recurring-return2040',
              'ical': 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20261207T100000\r\nDTEND:20261207T110000\r\n' +
                  'SUMMARY:Weekly return GH-2040\r\nRRULE:FREQ=WEEKLY\r\nEND:VEVENT\r\nEND:VCALENDAR',
              'calendar': 'test-calendar' }];
            component.calendarservice.syncCaldav(true);
            component.viewDate = new Date(2027, 9, 15);
            fixture.detectChanges();

            const octoberOccurrences = () => fixture.debugElement.nativeElement
                .querySelectorAll('button.calendarMonthDayEvent').length;
            const before = octoberOccurrences();
            expect(before).toBeGreaterThan(1, 'recurring events are shown on the October 2027 page');

            component.setView(RunboxCalendarView.Overview);
            fixture.detectChanges();
            component.setView(RunboxCalendarView.Month);
            fixture.detectChanges();
            expect(octoberOccurrences()).toBe(before,
                'returning from Overview keeps the recurring events visible on the October 2027 page');

            component.calendarservice.syncCaldav(true);
            fixture.detectChanges();
            expect(octoberOccurrences()).toBe(before,
                'synchronizing after returning from Overview keeps the recurring events visible');
        } finally {
            jasmine.clock().uninstall();
        }
    });
    // GH-2040: an event created locally is shown right away, so opening Overview before the next
    // synchronization must keep it, even though the server list has not been reloaded yet.
    it('should keep a locally created event in Overview before the next synchronization (GH-2040)', () => {
        jasmine.clock().install();
        try {
            jasmine.clock().mockDate(new Date(2026, 11, 10, 12, 0, 0));
            mockData['events'] = [{ 'id': 'test-calendar/existing2040',
              'ical': 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20261215T100000\r\nDTEND:20261215T110000\r\n' +
                  'SUMMARY:Existing GH-2040\r\nEND:VEVENT\r\nEND:VCALENDAR',
              'calendar': 'test-calendar' }];
            component.calendarservice.syncCaldav(true);
            fixture.detectChanges();

            const vevent = new ICAL.Component(ICAL.parse(
                'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20271015T100000\r\nDTEND:20271015T110000\r\n' +
                'SUMMARY:Created GH-2040\r\nEND:VEVENT\r\nEND:VCALENDAR')).getFirstSubcomponent('vevent');
            const icalEvent = new ICAL.Event(vevent);
            const created = new RunboxCalendarEvent(
                undefined, icalEvent, icalEvent.startDate, icalEvent.endDate, 'Europe/London');
            created.calendar = 'test-calendar';
            component.calendarservice.addEvent(created);
            fixture.detectChanges();

            component.setView(RunboxCalendarView.Overview);
            fixture.detectChanges();
            const listed = Array.from<HTMLElement>(fixture.debugElement.nativeElement
                .querySelectorAll('.upcomingEventCard'))
                .filter((e: HTMLElement) => e.textContent.includes('Created GH-2040')).length;
            expect(listed).toBe(1, 'the locally created October 2027 event is listed in Overview');
        } finally {
            jasmine.clock().uninstall();
        }
    });

    // GH-2040: an event deleted locally disappears right away, so opening Overview before the next
    // synchronization must not bring it back from the events loaded earlier.
    it('should not restore a locally deleted event in Overview before the next synchronization (GH-2040)', () => {
        jasmine.clock().install();
        try {
            jasmine.clock().mockDate(new Date(2026, 11, 10, 12, 0, 0));
            mockData['events'] = [{ 'id': 'test-calendar/deleted2040',
              'ical': 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20271015T100000\r\nDTEND:20271015T110000\r\n' +
                  'SUMMARY:Deleted GH-2040\r\nEND:VEVENT\r\nEND:VCALENDAR',
              'calendar': 'test-calendar' }];
            component.calendarservice.syncCaldav(true);
            fixture.detectChanges();

            component.calendarservice.deleteEvent('test-calendar/deleted2040');
            fixture.detectChanges();
            component.setView(RunboxCalendarView.Overview);
            fixture.detectChanges();
            const listed = Array.from<HTMLElement>(fixture.debugElement.nativeElement
                .querySelectorAll('.upcomingEventCard'))
                .filter((e: HTMLElement) => e.textContent.includes('Deleted GH-2040')).length;
            expect(listed).toBe(0, 'the locally deleted October 2027 event is not listed in Overview');
        } finally {
            jasmine.clock().uninstall();
        }
    });
});
