/**
 * # Copyright (c) 2012-2025 Andreas Vogel andreas@wellenvogel.net
 #
 #  Permission is hereby granted, free of charge, to any person obtaining a
 #  copy of this software and associated documentation files (the "Software"),
 #  to deal in the Software without restriction, including without limitation
 #  the rights to use, copy, modify, merge, publish, distribute, sublicense,
 #  and/or sell copies of the Software, and to permit persons to whom the
 #  Software is furnished to do so, subject to the following conditions:
 #
 #  The above copyright notice and this permission notice shall be included
 #  in all copies or substantial portions of the Software.
 #
 #  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
 #  OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 #  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
 #  THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHERtime
 #  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 #  FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
 #  DEALINGS IN THE SOFTWARE.
 #
 */
import {injectDateIntoUrl} from "./helper";
import base from "../base";

export const parseXml = function (text: string): Document {
    let xmlDoc = undefined;
    if (window.DOMParser) {
        // code for modern browsers
        const parser = new DOMParser();
        xmlDoc = parser.parseFromString(text, "text/xml");
    } else {
        // code for old IE browsers
        // @ts-ignore
        xmlDoc = new ActiveXObject("Microsoft.XMLDOM");
        xmlDoc.async = false;
        xmlDoc.loadXML(text);
    }
    return xmlDoc;
};

export function getParam(key:string)
{
    const sp=new URLSearchParams(window.location.search);
    return sp.get(key);
}

export const urlToString = (url: any, opt_base?: string | URL): string => {
    if (typeof (url) === 'string') {
        url = new URL(url, opt_base);
    }
    if (!(url instanceof URL)) {
        return url;
    }
    if (url.origin === window.location.origin) {
        return url.pathname + url.search;
    }
    return url.toString();
}
export const reloadPage = () => {
    // @ts-ignore
    const url = injectDateIntoUrl(window.location);
    window.location.replace(url);
}
export const loadJs = (url: string | URL) => {
    const nUrl = injectDateIntoUrl(new URL(url, window.location.href));
    const fileref = document.createElement('script');
    fileref.setAttribute("type", "text/javascript");
    fileref.setAttribute("src", nUrl);
    document.head.appendChild(fileref);
}
/**
 * find the latest CSS element with lower or similar priority
 * @param type
 * @param priority
 * @returns [element,before]
 */
const findCss = (priority?: number): [Element, boolean] => {
    const elements = document.head.querySelectorAll(`[${DATA_NAME}]`);
    const elementsForSort = [];
    for (let i = 0; i < elements.length; i++) {
        const el = elements[i];
        const prio = el.getAttribute(DATA_NAME);
        if (prio == undefined) continue;
        const nPrio = Number(prio);
        if (isNaN(nPrio)) continue;
        elementsForSort.push({el: el, prio: nPrio});
    }
    if (elementsForSort.length < 1) {
        return [undefined, false]
    }
    //sort higher prio first (lowest prio at the end)
    elementsForSort.sort((a, b) => b.prio - a.prio);
    //with no prio we insert at the beginning (i.e. least important)
    if (priority == undefined) {
        return [elementsForSort[0].el, true];
    }
    for (const se of elementsForSort) {
        if (se.prio < priority) {
            return [se.el, true]; //before this one
        }
    }
    //we did not find any lower priority - so we inject at the end
    return [elementsForSort[elementsForSort.length - 1].el, false];
}
const injectHeadElement = (element: Element, priority?: number) => {
    const [existing, before] = findCss(priority);
    if (!existing) {
        document.head.appendChild(element);
    } else {
        if (before) {
            existing.before(element);
        } else {
            existing.after(element);
        }
    }
}
export const loadOrUpdateCss = (url?: string | URL, id?: string, priority?: number) => {
    if (id) {
        const existing = document.head.querySelector('#' + id) as HTMLLinkElement;
        if (existing && existing.href) {
            if (!url) {
                existing.disabled = true;
                return;
            }
            const nUrl = injectDateIntoUrl(new URL(url, window.location.href));
            existing.href = nUrl;
            existing.disabled = false;
            return true;
        }
    }
    if (!url) return false;
    const fileref = document.createElement("link");
    fileref.setAttribute("rel", "stylesheet");
    fileref.setAttribute("type", "text/css");
    const nUrl = injectDateIntoUrl(new URL(url, window.location.href));
    fileref.setAttribute("href", nUrl);
    if (id) fileref.setAttribute("id", id);
    if (priority !== undefined) {
        fileref.setAttribute(DATA_NAME, priority + "");
    }
    injectHeadElement(fileref, priority);
    return true;
}
export const createOrUpdateStyleSheet = (txt: string, id: string, priority?: number) => {
    if (!id) return;
    if (! base.hasWindow()) return;
    const existing = document.head.querySelector('#' + id);
    if (existing) {
        existing.innerHTML = txt;
    } else {
        const sheet = document.createElement('style');
        sheet.setAttribute("id", id);
        sheet.setAttribute("type", "text/css");
        if (priority !== undefined) {
            sheet.setAttribute(DATA_NAME, priority + "");
        }
        sheet.innerHTML = txt;
        injectHeadElement(sheet, priority);
    }
}
export const CSSPRIORITIES = {
    USER: 10,
    LAYOUT: 20,
    PLUGIN: 30,
    ADDON: 40,
    SYSTEM: 50,
}
const DATA_NAME = 'data-avnavcssprio';
export const injectBaseUrl = (url: string | URL, baseUrlIn?: URL | string): string => {
    if (!url) return;
    try {
        const baseUrl = baseUrlIn ? (new URL(baseUrlIn, window.location.href)) : window.location.href;
        return urlToString(url, baseUrl);
    } catch (e) {
        base.log(`error converting url ${url}, base ${baseUrlIn}: ${e}`);
    }
    return url as string;

}