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

import { RunboxCalendarEvent } from './runbox-calendar-event';

export const WEEKDAY_VALUES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

// Ordinal choices when a monthly/yearly rule repeats on a weekday
// ("the 1st Friday", "the last Friday").
export const WEEKDAY_ORDINAL_OPTIONS = [
    { name: 'All',  val: '0',  selected: false },
    { name: '1st',  val: '1',  selected: false },
    { name: '2nd',  val: '2',  selected: false },
    { name: '3rd',  val: '3',  selected: false },
    { name: '4th',  val: '4',  selected: false },
    { name: '5th',  val: '5',  selected: false },
    { name: 'last', val: '-1', selected: false },
];

// Options for the "on the ... of the month" select: ordinals when the rule
// repeats on a weekday, day numbers when it repeats on a day of the month.
export function recurrenceDayOptions(byWeekday: boolean, monthYearDays: any[]): any[] {
    return byWeekday ? WEEKDAY_ORDINAL_OPTIONS : monthYearDays;
}

export interface RecurrenceFormState {
    recurring_frequency: string;
    recur_interval: number;
    recur_by_months: string[];
    recur_by_monthyeardays: string[];
    recur_by_weekdays: string[];
    recurs_on_weekdays: string[];
}

/**
 * Build the recurrence tab's initial form values from an existing event.
 *
 * Monthly/yearly BYDAY rules can carry a signed ordinal ("1FR", "-1FR").
 * Negative ordinals (e.g. "last Friday") must be kept as-is so that a
 * title-only edit saves the original rule back unchanged (issue #2056).
 */
export function buildRecurrenceFormState(event: RunboxCalendarEvent, eventStart: Date): RecurrenceFormState {
    const recurring_frequency = event.recurringFrequency;
    const recur_interval = event.recurInterval;
    let recur_by_months = ['year'];
    let recur_by_monthyeardays: string[] = [];
    let recur_by_weekdays: string[] = [];
    const recurs_on_weekdays: string[] = [];

    // This is a list of objects with 'day' + 'numth' keys
    // numth is only set for monthly recurrences
    // for weekly, just list the day values
    const setDays = event.recursByDay as any[];
    WEEKDAY_VALUES.forEach((val) => {
        const hasDay = setDays.find((entry) => entry['day'] === val);
        if (hasDay) {
            const numth = parseInt(hasDay['numth'], 10);
            if (!isNaN(numth) && numth !== 0) {
                // keep negative ordinals too: -1 means "last <weekday> of the month"
                recur_by_monthyeardays.push(String(numth));
            }
            recurs_on_weekdays.push(val);
        }
    });
    if (recur_by_monthyeardays.length === 0) {
        recur_by_monthyeardays = ['0'];
    }
    recur_by_weekdays = recurs_on_weekdays.slice();
    // day(s) of the month a monthly recurs:
    if ((recurring_frequency === 'MONTHLY' || recurring_frequency === 'YEARLY')
        && event.recursByMonthDay.length > 0) {
        recur_by_monthyeardays = event.recursByMonthDay;
        recur_by_weekdays = ['day'];
    }
    if (recurring_frequency === 'YEARLY'
        && event.recursByYearDay.length > 0) {
        recur_by_monthyeardays = event.recursByYearDay;
        recur_by_weekdays = ['day'];
    }
    if (recur_by_monthyeardays.length === 0) {
        // neither, set defaults in case its changed to either of these
        recur_by_monthyeardays = [eventStart.getDate().toString()];
    }
    if (recur_by_weekdays.length === 0) {
        recur_by_weekdays = ['day'];
    }
    // month event occurs if yearly:
    if (recurring_frequency === 'YEARLY' && event.recursByMonth.length > 0) {
        recur_by_months = event.recursByMonth;
    } else {
        recur_by_months = [String(eventStart.getMonth() + 1)];
    }

    return {
        recurring_frequency,
        recur_interval,
        recur_by_months,
        recur_by_monthyeardays,
        recur_by_weekdays,
        recurs_on_weekdays,
    };
}
