// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2018 Runbox Solutions AS (runbox.com).
//
// This file is part of Runbox 7.
//
// Runbox 7 is free software: You can redistribute it and/or modify it
// under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Runbox 7 is distributed in the hope that it will be useful, but
// WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
// General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Runbox 7. If not, see <https://www.gnu.org/licenses/>.
// --------- END RUNBOX LICENSE ---------

import { MatIconRegistry } from '@angular/material/icon';
import { of } from 'rxjs';

// Test-only helper. The application registers its SVG icon sprite in
// app.module.ts; isolated component TestBeds do not, so every `<mat-icon>`
// rendered by a spec made MatIconRegistry log an application-level error
// ("Error retrieving icon …") into the karma output even though nothing was
// asserting on icons. Providing this stub keeps the component templates real
// (the `mat-icon` element and its static `svgIcon` attribute still render, so
// selectors like `mat-icon[svgIcon="check"]` keep working) while removing the
// noise. Assertions are unaffected: no spec asserts on icon contents.
const stubRegistry = {
    getNamedSvgIcon: (name: string) => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('data-stub-icon', name);
        return of(svg as unknown as SVGElement);
    },
    getDefaultColor: () => 'accent',
};

export const STUB_MAT_ICON_REGISTRY = {
    provide: MatIconRegistry,
    useValue: stubRegistry,
};
