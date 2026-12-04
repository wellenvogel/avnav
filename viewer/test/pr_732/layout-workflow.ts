// Regression for https://github.com/wellenvogel/avnav/issues/732.
// Run only against a disposable server prepared as described in README.md.
import {createRequire} from 'node:module';
import * as assert from 'node:assert/strict';

const requireModule = createRequire(process.cwd() + '/browser-test.cjs');
const {chromium} = requireModule(process.env.PLAYWRIGHT_MODULE || 'playwright-core');

async function main() {
    const url = process.env.AVNAV_TEST_URL;
    if (!url || !/^http:\/\/127\.0\.0\.1:\d+\//.test(url)) {
        throw new Error('Set AVNAV_TEST_URL to the disposable loopback server viewer URL');
    }
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true
    });
    const context = await browser.newContext({viewport: {width:1280, height:900}});
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const menu = async (item:string) => {
        if (!await page.locator('.' + item).isVisible()) {
            await page.locator('.button.MainNav:visible').click();
        }
        await page.locator('.' + item).click();
        if (item === 'MMgpspage') {
            await page.locator('.button.Gps1:visible').click();
            await page.locator('#gpspage .XteDisplay').waitFor();
        }
    };
    const openEditor = async (newName?:string) => {
        await menu('MMlayoutspage');
        await page.locator('.button.EditLayout:visible').click();
        if (newName) {
            await page.locator('.dialog input').fill(newName);
            await page.locator('.dialog .DBOk').click();
        }
        await page.locator('.button.LayoutFinished:visible').waitFor();
        await menu('MMgpspage');
        await page.locator('#gpspage .COG').first().waitFor();
    };
    const save = async () => {
        await page.locator('.button.LayoutFinished:visible').click();
        await page.locator('.dialog .DBOk').click();
        await page.locator('.button.LayoutFinished:visible').waitFor({state:'hidden'});
    };
    const clickWidget = async (name:string) => {
        const widget = page.locator('#gpspage .' + name).first();
        await widget.waitFor();
        // Playwright waits for page transitions before sending a real pointer click.
        await widget.click({position:{x:20,y:10}});
        await page.locator('.editWidgetDialog').waitFor();
    };
    const widgetName = process.env.AVNAV_TEST_WIDGET || 'userHiddenNull';
    const hiddenOutsideEditing = widgetName !== 'userVisibleControl';
    const layoutName = 'test732_' + Date.now();
    try {
        await page.goto(url);
        await page.locator('.WarningOK').click();
        await page.locator('.selectLayout').waitFor();
        await page.locator('.selectLayout .DBOk').click();
        await page.locator('.button.MainNav:visible').waitFor();
        if (await page.locator('.dialog .DBCancel').isVisible()) {
            await page.locator('.dialog .DBCancel').click();
        }
        await openEditor(layoutName);
        await clickWidget('BRG');
        await page.locator('.editWidgetDialog .selectElement .input').click();
        await page.getByText(widgetName, {exact:true}).click();
        await page.locator('.editWidgetDialog .DBUpdate').click();
        await page.locator('#gpspage .' + widgetName).waitFor();
        console.log('PASS widget remains accessible after adding it');

        await clickWidget(widgetName);
        await page.locator('.editWidgetDialog .caption input').fill('Edited hidden');
        await page.locator('.editWidgetDialog .DBUpdate').click();
        await page.locator('#gpspage .' + widgetName).getByText('Edited hidden',{exact:true}).waitFor();
        console.log('PASS widget caption can be edited');

        await page.locator('#gpspage .' + widgetName).dragTo(page.locator('#gpspage .widgetContainer').nth(1).locator('.widget').first());
        await page.locator('#gpspage .widgetContainer').nth(1).locator('.' + widgetName).waitFor();
        console.log('PASS native drag/drop moves the widget between panels');
        await save();
        await page.reload();
        await page.locator('.button.MainNav:visible').waitFor();
        if (await page.locator('.dialog .DBCancel').isVisible()) await page.locator('.dialog .DBCancel').click();
        await menu('MMgpspage');
        await page.locator('#gpspage .COG').first().waitFor();
        if (!hiddenOutsideEditing) await page.locator('#gpspage .' + widgetName).waitFor();
        assert.equal(await page.locator('#gpspage .' + widgetName).count(), hiddenOutsideEditing ? 0 : 1);
        console.log('PASS expected visibility outside editing after save/reload');

        await openEditor();
        await page.locator('#gpspage .widgetContainer').nth(1).locator('.' + widgetName).waitFor();
        await page.locator('#gpspage .' + widgetName).getByText('Edited hidden',{exact:true}).waitFor();
        console.log('PASS saved position and caption survive reload and re-edit');
        await clickWidget(widgetName);
        await page.locator('.editWidgetDialog .DBDelete').click();
        await page.locator('#gpspage .' + widgetName).waitFor({state:'detached'});
        assert.equal(await page.locator('#gpspage .' + widgetName).count(),0);
        await save();
        await page.reload();
        await page.locator('.button.MainNav:visible').waitFor();
        if (await page.locator('.dialog .DBCancel').isVisible()) await page.locator('.dialog .DBCancel').click();
        await openEditor();
        assert.equal(await page.locator('#gpspage .' + widgetName).count(),0);
        console.log('PASS deletion persists after save/reload/re-edit');

        // Built-in AIS widgets already have their own editing fallback.
        // Exercise it on the navigation page, with no AIS data supplied.
        await menu('MMnavpage');
        if (await page.locator('.dialog .DBCancel').isVisible()) await page.locator('.dialog .DBCancel').click();
        await page.locator('#navpage .AisTarget').first().click();
        await page.locator('.editWidgetDialog').waitFor();
        await page.locator('.editWidgetDialog .DBCancel').click();
        console.log('PASS built-in AIS widget can be selected in the navigation editor');
        await save();
        await page.locator('#navpage .AisTarget').waitFor({state:'hidden'});
        console.log('PASS built-in AIS widget is hidden without targets outside editing');
    } catch (error) {
        if (process.env.AVNAV_TEST_SCREENSHOT) {
            await page.screenshot({path:process.env.AVNAV_TEST_SCREENSHOT, fullPage:true})
                .catch((captureError:Error) => console.error(captureError.message));
        }
        throw error;
    } finally {
        await browser.close();
    }
}

main().catch(error => {console.error(error); process.exitCode=1;});
