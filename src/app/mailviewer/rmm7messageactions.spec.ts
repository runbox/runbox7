// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2026 Runbox Solutions AS (runbox.com).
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

import { of } from 'rxjs';
import { RMM7MessageActions } from './rmm7messageactions';

describe('RMM7MessageActions snackbar auto-close', () => {
    let actions: RMM7MessageActions;
    let snackBarSpy: { open: jasmine.Spy };
    let rmmapiMock: any;

    beforeEach(() => {
        snackBarSpy = {
            open: jasmine.createSpy('open'),
        };
        rmmapiMock = {
            trainSpam: jasmine.createSpy('trainSpam').and.returnValue(of({
                status: 'success',
                result: { feedback: 'Reported as spam', changed_time: 0 },
            })),
            blockSender: jasmine.createSpy('blockSender').and.returnValue(of({ status: 'success' })),
            allowSender: jasmine.createSpy('allowSender').and.returnValue(of({ status: 'success' })),
            showBackendErrors: jasmine.createSpy('showBackendErrors'),
        };

        actions = new RMM7MessageActions();
        actions.snackBar = snackBarSpy as any;
        actions.rmmapi = rmmapiMock;
        actions.mailViewerComponent = {
            messageId: 42,
            close: jasmine.createSpy('close'),
        } as any;
        actions.searchService = {
            localSearchActivated: false,
            deleteMessages: jasmine.createSpy('deleteMessages'),
            indexWorker: { postMessage: jasmine.createSpy('postMessage') },
        } as any;
        actions.messageListService = {
            spamFolderName: 'Spam',
            moveMessages: jasmine.createSpy('moveMessages'),
            messagesById: {},
        } as any;
    });

    it('should configure a duration when reporting spam', () => {
        actions.trainSpam({ is_spam: true });

        expect(snackBarSpy.open).toHaveBeenCalledWith(
            'Reporting spam',
            'Dismiss',
            jasmine.objectContaining({ duration: jasmine.any(Number) })
        );
        const firstConfig = snackBarSpy.open.calls.argsFor(0)[2];
        expect(firstConfig.duration).toBeGreaterThan(0);
    });

    it('should configure a duration when spam reporting returns an error', () => {
        rmmapiMock.trainSpam.and.returnValue(of({ status: 'error' }));
        actions.trainSpam({ is_spam: true });

        const errorCall = snackBarSpy.open.calls.allArgs().find(
            args => args[0] === 'There was an error with Spam functionality. Please try again.'
        );
        expect(errorCall).toBeDefined();
        expect(errorCall[2]).toEqual(jasmine.objectContaining({ duration: jasmine.any(Number) }));
        expect(errorCall[2].duration).toBeGreaterThan(0);
    });

    it('should configure a duration when blocking a sender', () => {
        actions.blockSender('spam@example.com');

        expect(snackBarSpy.open).toHaveBeenCalledWith(
            'Blocking sender: spam@example.com',
            null,
            jasmine.objectContaining({ duration: jasmine.any(Number) })
        );
        expect(snackBarSpy.open).toHaveBeenCalledWith(
            'spam@example.com added to Block list.',
            'Dismiss',
            jasmine.objectContaining({ duration: jasmine.any(Number) })
        );
    });

    it('should configure a duration when allowing a sender', () => {
        actions.allowSender('friend@example.com');

        expect(snackBarSpy.open).toHaveBeenCalledWith(
            'Allowing sender: friend@example.com',
            null,
            jasmine.objectContaining({ duration: jasmine.any(Number) })
        );
        expect(snackBarSpy.open).toHaveBeenCalledWith(
            'friend@example.com added to Allow list.',
            'Dismiss',
            jasmine.objectContaining({ duration: jasmine.any(Number) })
        );
    });
});
