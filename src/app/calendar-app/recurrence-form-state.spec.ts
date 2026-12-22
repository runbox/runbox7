// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2026 Runbox Solutions AS (runbox.com).
//
// This file is part of Runbox 7.
//
// Runbox 7 is free software: You can redistribute it and/or modify it
// under the terms of the GNU General Public License as published by the
// Free Software Foundation, either version 3 of the License, or (at your
// option) any later version.
// ---------- END RUNBOX LICENSE ----------

import { RunboxCalendarEvent, RecurSaveType } from './runbox-calendar-event';
import { buildRecurrenceFormState, recurrenceDayOptions, WEEKDAY_ORDINAL_OPTIONS } from './recurrence-form-state';
import ICAL from 'ical.js';
import moment from 'moment';

function eventFromIcs(ics: string): RunboxCalendarEvent {
    const component = new ICAL.Component(ICAL.parse(ics));
    const vevent = new ICAL.Event(component.getFirstSubcomponent('vevent'));
    return new RunboxCalendarEvent('testcal/testev', vevent, vevent.startDate, vevent.endDate, 'UTC');
}

const lastFridayIcs = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Local//EN', 'BEGIN:VEVENT',
    'UID:sample@example.org', 'DTSTAMP:20261201T000000Z', 'SUMMARY:Review',
    'DTSTART:20270129T100000Z', 'DTEND:20270129T110000Z',
    'RRULE:FREQ=MONTHLY;BYDAY=-1FR',
    'END:VEVENT', 'END:VCALENDAR',
].join('\r\n');

describe('buildRecurrenceFormState', () => {
    it('keeps a negative BYDAY ordinal (-1FR) in the form state (#2056)', () => {
        const event = eventFromIcs(lastFridayIcs);
        const state = buildRecurrenceFormState(event, event.start);
        expect(state.recurring_frequency).toBe('MONTHLY');
        expect(state.recur_by_weekdays).toEqual(['FR']);
        expect(state.recur_by_monthyeardays).toEqual(['-1']);
        expect(state.recurs_on_weekdays).toEqual(['FR']);
    });

    it('keeps positive and unnumbered BYDAY rules unchanged', () => {
        const positive = buildRecurrenceFormState(
            eventFromIcs(lastFridayIcs.replace('BYDAY=-1FR', 'BYDAY=1FR')), new Date(2027, 0, 29));
        expect(positive.recur_by_monthyeardays).toEqual(['1']);
        expect(positive.recur_by_weekdays).toEqual(['FR']);
        const plain = buildRecurrenceFormState(
            eventFromIcs(lastFridayIcs.replace('BYDAY=-1FR', 'BYDAY=FR')), new Date(2027, 0, 29));
        expect(plain.recur_by_monthyeardays).toEqual(['0']);
        expect(plain.recur_by_weekdays).toEqual(['FR']);
    });

    it('offers ordinals (including last) for weekday rules and day numbers otherwise (#1324)', () => {
        const event = eventFromIcs(lastFridayIcs);
        const state = buildRecurrenceFormState(event, event.start);
        const monthDays = [{ name: 'All', val: '0' }, { name: '15th', val: '15' }];
        const weekdayOptions = recurrenceDayOptions(state.recur_by_weekdays[0] !== 'day', monthDays);
        expect(weekdayOptions).toEqual(WEEKDAY_ORDINAL_OPTIONS);
        expect(weekdayOptions.map((o) => o.val)).toEqual(['0', '1', '2', '3', '4', '5', '-1']);
        expect(weekdayOptions.find((o) => o.val === '-1').name).toBe('last');
        expect(recurrenceDayOptions(false, monthDays)).toEqual(monthDays);
    });

    it('saves a title-only edit of a last-Friday series back as BYDAY=-1FR (#2056)', () => {
        const event = eventFromIcs(lastFridayIcs);
        const state = buildRecurrenceFormState(event, event.start);
        // what EventEditorDialogComponent.onSubmitClick() passes to updateEvent()
        event.updateEvent(
            moment.utc('2027-01-29T10:00:00Z'),
            moment.utc('2027-01-29T11:00:00Z'),
            false,
            event.calendar,
            RecurSaveType.ALL_OCCURENCES,
            'Revised',
            undefined, undefined,
            true,
            state.recurring_frequency,
            state.recur_interval,
            state.recur_by_weekdays,
            state.recur_by_months,
            state.recur_by_monthyeardays,
        );
        expect(event.toIcal()).toContain('RRULE:FREQ=MONTHLY;BYDAY=-1FR');
    });
});
