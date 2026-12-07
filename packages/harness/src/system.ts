import { $, driver } from '@wdio/globals'
import { appId } from './config.js'
import { androidHomeApp, androidOpenLink } from './device.js'
import { record } from './timing.js'
import { deviceSerial, el, exists, inFront, openLink, waitFor } from './ui.js'

// What is not the app's own screen, the same on Android and iOS: the keyboard
// and the system's offers around a field, other apps a test ends up in, the
// system's prompts, a sign-in on the web, and links as the system delivers
// them. A spec that calls getCurrentPackage, a key code or a UiSelector for
// one of these is a spec for one platform: these keep it one file for both.

const ownId = () => appId(driver.isAndroid ? 'android' : 'ios')

// ---- typing ------------------------------------------------------------------

/**
 * Types into a field and, on iOS, checks that all of it arrived. There the
 * keys sent while the keyboard is still coming up are lost after the first
 * one, while the same text typed with the keyboard already up arrives whole.
 * Nobody types that early by hand. So the field gets the focus first, and
 * text that came short is typed again.
 */
export async function typeInto(testID: string, text: string) {
  const field = await waitFor(testID)
  if (driver.isAndroid) {
    await field.setValue(text)
    return
  }
  for (let attempt = 0; ; attempt++) {
    await field.click()
    await driver.pause(700)
    await field.clearValue()
    await field.addValue(text)
    if ((await field.getText()) === text) return
    if (attempt === 2) {
      throw new Error(`"${testID}" kept losing the text typed into it`)
    }
    record(`typing: "${testID}" lost part of its text, typed again`, 0)
  }
}

/**
 * iOS, with AutoFill on in the phone's Settings: once a sign-in form goes,
 * the system offers to keep the password that was typed ("Save Password?"),
 * over the app and whatever the test looks for next. Answered Not Now. True
 * when the offer came (Android: never).
 */
export async function declineSavePassword() {
  if (driver.isAndroid) return false
  // it comes up a moment after the form has gone
  for (let attempt = 0; attempt < 6; attempt++) {
    if ((await iosAlertButtons()).includes('Not Now')) {
      await driver.execute('mobile: alert', {
        action: 'dismiss',
        buttonLabel: 'Not Now',
      })
      await driver.pause(500)
      record('save password offer (Not Now)', 0)
      return true
    }
    await driver.pause(500)
  }
  return false
}

// ---- system prompts ----------------------------------------------------------

/** iOS: the buttons of the system alert on screen, none without one (Android: none) */
export async function iosAlertButtons(): Promise<string[]> {
  if (driver.isAndroid) return []
  try {
    return await driver.execute('mobile: alert', { action: 'getButtons' })
  } catch {
    return []
  }
}

/**
 * iOS: waits for a system alert that has this button and presses it. For the
 * prompts acceptIosAlert can't answer the right way: "Open in …?" (`Open`),
 * "… Wants to Use … to Sign In" (`Continue`, or `Cancel` for a test of that).
 */
export async function answerIosAlert(button: string, timeout = 20000) {
  await driver.waitUntil(
    async () => (await iosAlertButtons()).includes(button),
    {
      timeout,
      timeoutMsg: `no system alert with a "${button}" button (${timeout / 1000}s)`,
    },
  )
  await driver.execute('mobile: alert', {
    action: 'accept',
    buttonLabel: button,
  })
}

// ---- other apps --------------------------------------------------------------

/** the app on screen: its package (Android) or bundle id (iOS) */
export async function appInFront(): Promise<string | undefined> {
  if (driver.isAndroid) return driver.getCurrentPackage()
  const info = (await driver.execute('mobile: activeAppInfo')) as {
    bundleId?: string
  }
  return info.bundleId
}

/** Home: the app goes to the background, still running */
export async function pressHome() {
  await (driver.isAndroid
    ? driver.execute('mobile: pressKey', { keycode: 3 })
    : driver.execute('mobile: pressButton', { name: 'home' }))
  await driver.waitUntil(async () => !(await inFront()), {
    timeout: 10000,
    timeoutMsg: 'the app is still in front after Home',
  })
}

/**
 * Back to the app from wherever a test ended up: another app it opened (the
 * browser, a share target, Settings) is closed, so it is not what a later
 * test finds on screen, and the app comes to the front. The home screen is
 * left alone. Nothing to do with the app already in front.
 */
export async function returnToApp() {
  if (await inFront()) return
  const other = await appInFront()
  const home = driver.isAndroid
    ? androidHomeApp(deviceSerial())
    : 'com.apple.springboard'
  if (other && other !== home) {
    // a system screen may refuse to be closed: coming back is what counts
    await driver.terminateApp(other).catch(() => {})
  }
  await driver.activateApp(ownId())
  await driver.waitUntil(inFront, {
    timeout: 10000,
    timeoutMsg: 'the app did not come back to the front',
  })
}

// ---- a sign-in on the web ----------------------------------------------------
//
// A sign-in page on the web (OAuth, a company's sign-in, "Sign in with …")
// opens in the browser on Android: another app in front. On iOS it opens in a
// sheet over the app (ASWebAuthenticationSession), after the system's "…
// Wants to Use … to Sign In" prompt; the sheet and the page in it are in the
// app's own tree, the prompt is a system alert.

/** iOS: the sign-in sheet's bar, as XCUITest names it */
export const IOS_SIGN_IN_SHEET = 'TopBrowserBar'
const IOS_SIGN_IN_SHEET_CLOSE =
  '-ios class chain:**/XCUIElementTypeOther[`name == "TopBrowserBar"`]/**/XCUIElementTypeButton[`name == "Close"`]'

/** the sign-in page is up: the browser in front (Android), the sheet (iOS) */
export async function webSignInOpen() {
  return driver.isAndroid ? !(await inFront()) : exists(IOS_SIGN_IN_SHEET)
}

/**
 * After the tap that starts a sign-in on the web: waits for its page. On iOS
 * it answers the system's prompt with Continue first.
 */
export async function waitForWebSignIn(timeout = 20000) {
  if (driver.isAndroid) {
    await driver.waitUntil(async () => !(await inFront()), {
      timeout,
      timeoutMsg: `no browser came up over the app (${timeout / 1000}s)`,
    })
    return
  }
  await answerIosAlert('Continue', timeout)
  await waitFor(IOS_SIGN_IN_SHEET, timeout)
}

/** the user closing the sign-in page: Back on Android, the sheet's Close on iOS */
export async function closeWebSignIn() {
  if (driver.isAndroid) {
    await driver.back()
    return
  }
  await $(IOS_SIGN_IN_SHEET_CLOSE).click()
  await el(IOS_SIGN_IN_SHEET).waitForExist({
    timeout: 10000,
    reverse: true,
    timeoutMsg: 'the sign-in sheet is still there after Close',
  })
}

/**
 * Leaves a sign-in on the web wherever it got to, and the app in front: for
 * an afterEach. iOS: the prompt refused if it is still up, the sheet closed
 * if it is. Android: the browser closed.
 */
export async function leaveWebSignIn() {
  if (driver.isAndroid) return returnToApp()
  if ((await iosAlertButtons()).includes('Cancel')) {
    await driver.execute('mobile: alert', {
      action: 'accept',
      buttonLabel: 'Cancel',
    })
  }
  if (await exists(IOS_SIGN_IN_SHEET)) await closeWebSignIn()
}

// ---- links, as the system delivers them --------------------------------------

/**
 * Opens a link with no app named, as a tap on it in another app would: the
 * system decides who gets it. A website link the app claims and the system
 * verified opens the app (an Android App Link, an iOS universal link); one it
 * didn't opens the browser. `openLink` names the app, so it proves the
 * routing; this proves the claim.
 */
export async function openLinkAsSystem(url: string) {
  if (driver.isAndroid) return androidOpenLink(deviceSerial(), url)
  await driver.execute('mobile: deepLink', { url })
}

/**
 * The app closed, then started by a link: what a tap on a link does when the
 * app is not running. The link reaches the app as its launch link, another
 * path in the app than a link that arrives while it runs.
 */
export async function openLinkCold(link: string) {
  await driver.terminateApp(ownId())
  await openLink(link)
}
