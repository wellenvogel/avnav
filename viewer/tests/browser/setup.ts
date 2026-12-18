/// <reference types="@vitest/browser/matchers" />
/// <reference types="vite/client" />
/// <reference types="msw/vite/client" />
import "@testing-library/jest-dom/vitest";
import 'vitest/browser';
import {Locator,locators} from 'vitest/browser'
import '@/style/avnav_viewer_new.less'
declare module 'vitest/browser'{
    interface LocatorSelectors{
        getByCss(css:string):Locator
        getButton(name:string):Locator
        getDialogButton(name:string):Locator
    }
}
locators.extend({
    getByCss(css){
        return css;
    },
    getButton(name:string){
        return `.button.${name}`
    },
    getDialogButton(name:string){
        return `.button.dialogButton.${name}`
    }
})
if (!import.meta.env.CI && typeof document !== 'undefined') {
    const script = document.createElement('script')
    script.src = 'http://localhost:8097'
    document.head.appendChild(script)
}

