/**
 * Created by andreas on 02.05.14.
 */

import React, {Fragment, useEffect, useRef, useState} from 'react';
import {PageFrame, PageLeft, PageProps} from '../components/Page';
import Requests from '../util/requests';
import AvNavVersion from '../util/avnavVersion';
import {useHistory} from "../components/HistoryProvider";
import {PAGEIDS} from "../util/pageids";
import ButtonList from "../components/ButtonList";
import {ButtonDef, updateButtons} from "../components/Button";
import {InjectMainMenu, useInitialButton} from "./MainNav";
import {GeneralWithCancel} from "./GeneralButtons";
import {getPageTitle} from "../components/pagetitles";
// @ts-ignore
import infoUrl from '../static/info.html?url';
// @ts-ignore
import licenseJsonUrl from 'virtual:license-json-url';
// @ts-ignore
import privacyUrl from '../static/privacy-en.html?url';

const LINK_TARGET='license';

const getLicenseLink = (entry:any) => {
    const raw = entry?.link || entry?.url || entry?.homepage;
    if (typeof raw === "string" && raw.length > 0) return raw;
    if (typeof entry?.name === "string" && entry.name.length > 0) {
        return `https://www.npmjs.com/package/${encodeURIComponent(entry.name)}`;
    }
    return undefined;
};
interface LicenseProps{
    name: string,
    identifier?:string
    version?:string
    url?:string
}
const LicenseEntry=(props:LicenseProps)=>{
    const link=getLicenseLink(props);
    return <Fragment><h3 className={'license'}>
        {props.name}&nbsp;{props.version||""}
    </h3>
        {!!link && <p><a href={link} target={LINK_TARGET}>{link}</a></p>}
    <p>
        {props.identifier||""}
    </p>
    </Fragment>

}

const LicenseList = ({entries}:{entries:any[]}) => {
    if (!Array.isArray(entries) || entries.length === 0) return null;
    const sorted = [...entries].sort((a, b) => `${a?.name || ""}`.localeCompare(`${b?.name || ""}`));
    return <Fragment>{sorted.map((entry) => LicenseEntry(entry))}</Fragment>
};

const InfoPage=(props:PageProps)=> {
    const history = useHistory();
    const infoRef = useRef<HTMLDivElement>(null);
    const frameRef = useRef<HTMLDivElement>(null);
    const privacyRef = useRef<HTMLDivElement>(null);
    const [info,setInfo]=useState("");
    const [license,setLicense]=useState<any[]>(null);
    const [privacy,setPrivacy]=useState("");
    const currentButtons=useRef<ButtonDef[]>(null);
    const buttonActions = {
        Cancel: {
            onClick: () => {
                history.replace(PAGEIDS.SERVER);
            },
            visible: history.isPrevious(PAGEIDS.SERVER),
        }
    }
    currentButtons.current=InjectMainMenu(props.id,updateButtons(GeneralWithCancel,buttonActions));
    useInitialButton(currentButtons);
    const showLicense=()=>{
        const target=infoRef.current;
        if (! target) return;
        const parent=frameRef.current;
        if (! parent) return;
        parent.scrollTop=0;
    }
    const showPrivacy=()=>{
        const target= privacyRef.current;
        if (! target) return;
        const parent=frameRef.current;
        if (! parent) return;
        parent.scrollTop=target.offsetTop-parent.offsetTop;
    }
    useEffect(()=> {
        Requests.getHtmlOrText(infoUrl).then((text) => {
            setInfo(text);
        }, () => {
        });
        Requests.getHtmlOrText(licenseJsonUrl).then((text) => {
            try {
                setLicense(JSON.parse(text));
            } catch {
                setLicense(null);
            }
        }, () => {
        });
        Requests.getHtmlOrText(privacyUrl).then((text) => {
            setPrivacy(text);
        }, () => {
        });
    },[]);
    useEffect(() => {
        if (! infoRef.current) return;
        for (let link of Array.from(infoRef.current.querySelectorAll('a'))) {
            const ctarget=link.getAttribute('target');
            if (!ctarget) link.setAttribute('target', LINK_TARGET);
        }
    }, [infoRef,license]);
    return <PageFrame id={props.id}>
        <PageLeft id={props.id} title={getPageTitle(props.id)}>
            <div className="linkWrapper">
                <div className="link" onClick={showLicense}>License</div>
                <div className="link" onClick={showPrivacy}>PrivacyInfo</div>
            </div>
            <div className="avnavVersion">{ "Version: "+AvNavVersion()}</div>
            <div className="listContainer scrollable" ref={frameRef}>
            <div className="infoFrame" >
                <div className="infoText" dangerouslySetInnerHTML={{__html: info}} ref={infoRef}>
                </div>
                <div className="licenseText">
                    <LicenseList entries={license}/>
                </div>
                <div className="privacyText" dangerouslySetInnerHTML={{__html: privacy}} ref={privacyRef}>
                </div>
            </div>
            </div>
        </PageLeft>
        <ButtonList page={props.id} itemList={currentButtons.current}></ButtonList>
        </PageFrame>
}

export default InfoPage;