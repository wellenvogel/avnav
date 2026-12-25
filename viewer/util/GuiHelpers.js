import globalStore from './globalstore.ts';
import KeyHandler from './keyhandler.ts';
import assign from 'object-assign';
import shallowcompare from "./compare";
import {scrollInContainer, useStateRef} from "./UiHelper";

const computeFactor=(scrollDim,clientDim)=>{
    if (scrollDim == null || scrollDim == 0 || isNaN(scrollDim)) return 1
    if (clientDim == null || clientDim == 0 || isNaN(clientDim)) return 1
    return 1+(scrollDim-clientDim)/scrollDim
}
const getElementFactor=(el)=>{
    const fheight=computeFactor(el.scrollHeight, el.clientHeight);
    const fwidth=computeFactor(el.scrollWidth, el.clientWidth);
    return Math.max(fheight, fwidth);
}
const resizeElementFont = (el) => {
    let MAX = 250;
    let MIN = 10;
    if (!el) return;
    let size = MAX;
    el.style.fontSize = size + "%";
    let fmax = getElementFactor(el);
    if (fmax > 1) {
        //make font smaller until it fits
        while (fmax > 1) {
            if (fmax < 1.1) fmax = 1.1;
            size = size / fmax
            el.style.fontSize = Math.max(size, MIN) + "%";
            if (size < MIN) {
                return
            }
            fmax = getElementFactor(el);
        }
    }
};

const resizeByQuerySelector=(querySelector)=>{
    let elements  = document.querySelectorAll(querySelector);
    if (elements.length < 0) {
        return;
    }
    for (let i = 0; i < elements.length; i++) {
        resizeElementFont(elements[i]);
    } 
};


/**
 * will call the provided callback on mount (param: false),umount(param: true), update(optional, param false)
 * will be injected after the existing lifecycle methods
 * @param thisref
 * @param callback
 * @param opt_onUpdate
 */
const lifecycleSupport=(thisref,callback,opt_onUpdate)=> {
    let oldmount = thisref.componentDidMount;
    let oldunmount = thisref.componentWillUnmount;
    let oldupdate = thisref.componentDidUpdate;
    const newmount = ()=> {
        if (oldmount) oldmount.apply(thisref);
        callback.apply(thisref,[false]);
        };
    const newunmount = ()=> {
        if (oldunmount) oldunmount.apply(thisref);
        callback.apply(thisref,[true]);
    };
    thisref.componentDidMount=newmount.bind(thisref);
    thisref.componentWillUnmount=newunmount.bind(thisref);
    if (opt_onUpdate){
        const newupdate = ()=> {
            if (oldupdate) oldupdate.apply(thisref);
            callback.apply(thisref,[false]);
        };
    }
};






const keyEventHandler=(thisref,callback,component,action)=>{
    const handler=(cbComponent,cbAction)=>{
        callback(cbComponent,cbAction);
    };
    lifecycleSupport(thisref,(isUmount)=>{
        if (isUmount){
            KeyHandler.deregisterHandler(handler);
        }
        else{
            KeyHandler.registerHandler(handler,component,action);
        }
    });
};
export {useTimer} from './UiHelper';

export {useKeyEventHandler, useKeyEventHandlerPlain} from './UiHelper'

/**
 * helper for maintaining an object inside a components state
 * it will add 2 fields to the state:
 *   values - the current values
 *   changed - a flag that is true if the values differ from the initialValues
 *             compared with shallowcompare
 * create a instance in the constructor:
 *    this.stateHelper=stateHelper(this,props.current);
 * later call it using
 *    this.stateHelper.changeValue(key,value)
 * @param thisref
 * @param initialValues
 * @param opt_namePrefix - prefix for the state variabe names
 */
export const stateHelper=(thisref,initialValues,opt_namePrefix)=>{
    let valueName="values";
    let changedName="changed";
    if (opt_namePrefix){
        valueName=opt_namePrefix+valueName;
        changedName=opt_namePrefix+changedName;
    }
    if (! thisref.state) thisref.state={};
    thisref.state[valueName]= assign({},initialValues);
    thisref.state[changedName]=false;
    let rt={
        setValue:(key,value)=>{
            let values=assign({},thisref.state[valueName]);
            if (values[key] == value) return;
            values[key]=value;
            let newState={};
            newState[valueName]=values;
            newState[changedName]=!shallowcompare(values,initialValues);
            thisref.setState(newState);
        },
        deleteValue:(key)=>{
            if (! (key in thisref.state[valueName])) return;
            let values=assign({},thisref.state[valueName]);
            delete values[key];
            let newState={};
            newState[valueName]=values;
            newState[changedName]=true;
            thisref.setState(newState);
        },
        setState:(partialState,opt_overwrite)=>{
            let values;
            if (! opt_overwrite) values=assign({},thisref.state[valueName],partialState);
            else values=partialState;
            let newState={};
            newState[valueName]=values;
            newState[changedName]=!shallowcompare(values,initialValues);
            thisref.setState(newState);
        },
        isChanged(){
            return thisref.state[changedName]||false;
        },
        isItemChanged(name){
            return ! shallowcompare(rt.getValue(name),initialValues[name]);
        },
        reset(opt_newInitial){
            let newState={};
            if (opt_newInitial){
                initialValues={...opt_newInitial}
            }
            newState[valueName]=assign({},initialValues);
            newState[changedName]=false;
            thisref.setState(newState);
        },
        getValues(opt_copy){
            if (opt_copy){
                return assign({},thisref.state[valueName]);
            }
            return thisref.state[valueName]||{};
        },
        getState(opt_copy){
            return rt.getValues(opt_copy)
        },
        getValue(key,opt_default){
            let v=rt.getValues()[key];
            if (v === undefined && opt_default !== undefined){
                v=opt_default;
            }
            return v;
        }
    };
    return rt;

};

export {useStateObject} from './UiHelper';


export default {
    resizeElementFont,
    resizeByQuerySelector,
    lifecycleSupport,
    scrollInContainer,
    keyEventHandler,
    stateHelper,
    useStateRef
};
