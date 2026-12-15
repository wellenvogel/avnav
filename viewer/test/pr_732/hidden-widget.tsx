/* eslint-disable @eslint-react/dom-no-flush-sync -- Standalone regression fixture: assertions need synchronous commits. */
import '../../avnav_viewer';
import React from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
// @ts-ignore WidgetFactory is not yet migrated to TypeScript.
import widgetFactory from '../../components/WidgetFactory';
import globalStore from '../../util/globalstore';
import keys from '../../util/keys';

// Regression for https://github.com/wellenvogel/avnav/issues/732.
// Exercise registered widgets and the same store flag used by the layout editor.
const results: {name:string, pass:boolean, error?:string, stack?:string}[]=[];
const check=(name:string, pass:unknown)=>results.push({name, pass:!!pass});
const host=document.createElement('div');
document.body.appendChild(host);
const root=createRoot(host);
let clicks=0;
let show=false;
let canvasCalls=0;
let initializations=0;
const name='HiddenRegression';
widgetFactory.registerWidget({name,
    renderHtml:()=>show?'<span>Live value</span>':null,
    renderCanvas:()=>{canvasCalls++;},
    initFunction:()=>{initializations++;}
});
const Widget=widgetFactory.createWidget({name,caption:''});
const editing=(value:boolean)=>flushSync(()=>globalStore.storeData(keys.gui.global.layoutEditing,value));
const render=()=>flushSync(()=>root.render(<Widget onClick={()=>{clicks++;}}/>));
try {
    editing(false);
    render();
    check('null is hidden outside layout editing',host.querySelector('.widget')===null);
    editing(true);
    const frame=host.querySelector<HTMLElement>('.widget');
    check('hidden widget has a selectable frame while editing',frame!==null);
    check('placeholder identifies the widget even without a caption',frame?.textContent.includes(name));
    frame?.click();
    check('placeholder preserves the editor click handler',clicks===1);
    check('hidden canvas is not rendered',canvasCalls===0);
    editing(false);
    check('leaving editing hides the placeholder',host.querySelector('.widget')===null);
    show=true;
    render();
    check('normal HTML remains visible',host.textContent.includes('Live value'));
    check('normal canvas renderer is called',canvasCalls>0);
    editing(true);
    check('visible content is preserved while editing',host.textContent.includes('Live value'));
    check('editing does not reinitialize the widget',initializations===1);
    flushSync(()=>root.unmount());
    widgetFactory.deregisterWidget(name);
    const undefinedName='UndefinedRegression';
    widgetFactory.registerWidget({name:undefinedName,renderHtml:():undefined=>undefined});
    const UndefinedWidget=widgetFactory.createWidget({name:undefinedName});
    const secondRoot=createRoot(host);
    flushSync(()=>secondRoot.render(<UndefinedWidget/>));
    check('undefined also remains selectable while editing',host.querySelector('.widget')!==null);
    editing(false);
    check('undefined stays hidden outside editing',host.querySelector('.widget')===null);
    flushSync(()=>secondRoot.unmount());
    widgetFactory.deregisterWidget(undefinedName);
} catch(error) {
    results.push({name:'test execution',pass:false,error:String(error),stack:error.stack});
}
host.remove();
document.getElementById('results').textContent=JSON.stringify(results,null,2);
(window as Window & {hiddenWidgetResults?:typeof results}).hiddenWidgetResults=results;
