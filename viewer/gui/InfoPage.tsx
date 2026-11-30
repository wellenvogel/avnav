/**
 * Created by andreas on 02.05.14.
 */

import React, {useEffect, useRef, useState} from 'react';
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

const escapeHtml = (value:string) => value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const renderLicenseHtml = (entries:any[]) => {
    if (!Array.isArray(entries) || entries.length === 0) return "";
    const sorted = [...entries].sort((a, b) => `${a?.name || ""}`.localeCompare(`${b?.name || ""}`));
    return `Used Libraries and their licenses:<br>
${sorted.map((entry) => `
<h3>${escapeHtml(`${entry.name || ""} ${entry.version || ""}`.trim())}</h3>
<p>${escapeHtml(entry.identifier || "UNKNOWN")}</p>`).join("\n")}`;
};

const InfoPage=(props:PageProps)=> {
    const history = useHistory();
    const infoRef = useRef<HTMLDivElement>(null);
    const frameRef = useRef<HTMLDivElement>(null);
    const privacyRef = useRef<HTMLDivElement>(null);
    const [info,setInfo]=useState("");
    const [license,setLicense]=useState("");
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
                setLicense(renderLicenseHtml(JSON.parse(text)));
            } catch {
                setLicense("");
            }
        }, () => {
        });
        Requests.getHtmlOrText(privacyUrl).then((text) => {
            setPrivacy(text);
        }, () => {
        });
    },[]);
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
                <div className="licenseText" dangerouslySetInnerHTML={{__html: license}} >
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