import {CallbackHandler} from "./callbackhandler.ts";


const txt="Really exit AvNav?";
export type LeaveHandlerCallback=(ev:BeforeUnloadEvent)=>boolean;
class LeaveHandler{
    private prevent: boolean=true;
    private subscriptions=new CallbackHandler<BeforeUnloadEvent>()
    constructor(){
        this.prevent=true;
        window.onbeforeunload=(ev)=>{
            this._callHandlers(ev);
            if (!this.prevent) return;
            (ev || window.event).returnValue =txt;
            if (ev){
                try{
                    ev.preventDefault();
                }catch (e){ /* empty */ }
            }
            return txt;
        }
    }
    subscribe(callback:LeaveHandlerCallback) {
        return this.subscriptions.register(callback);
    }

    _callHandlers(eventData:BeforeUnloadEvent) {
        return this.subscriptions.call(eventData);
    }


    stop(){
        this.prevent=false;
    }
    activate(delay:number) {
        window.setTimeout(()=>{this.prevent=true},delay||100);
    }

}

export default  new LeaveHandler();
