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

/**
 * Clear a CC/BCC field: empty the draft model's recipient array and
 * return the new visibility flag for that field (false = hidden).
 * Used when the user clicks the X button next to the CC/BCC input (#1183).
 */
export function clearRecipientField(model: { cc?: any[]; bcc?: any[] }, field: 'cc' | 'bcc'): boolean {
    model[field] = [];
    return false;
}
