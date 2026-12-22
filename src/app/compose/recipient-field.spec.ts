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

import { clearRecipientField } from './recipient-field';

describe('clearRecipientField', () => {
    it('empties the chosen field and hides it (#1183)', () => {
        const model = { cc: [{ address: 'cc@example.invalid' }], bcc: [{ address: 'bcc@example.invalid' }] };
        expect(clearRecipientField(model, 'cc')).toBe(false);
        expect(model.cc).toEqual([]);
        expect(model.bcc).toEqual([{ address: 'bcc@example.invalid' }]);
        expect(clearRecipientField(model, 'bcc')).toBe(false);
        expect(model.bcc).toEqual([]);
    });
});
