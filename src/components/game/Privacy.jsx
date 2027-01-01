import { Link } from 'react-router-dom'
import PublicShell from './PublicShell'
import { sponsorIsOn } from './AdSlot'
import { ADS_LIVE } from '../../lib/adsense'
import { ADSTERRA_LIVE } from '../../lib/adsterra'
import { contactAddress } from '../../lib/contact'
import { quietCard } from '../PlanBits'

// The privacy page, in plain language. It describes what the app really does (see the notes in docs/GAME.md);
// if the app changes what it collects or who it sends data to, change this page in the same pull request.

const UPDATED = '1 January 2027'
const CONTACT = contactAddress(import.meta.env.VITE_CONTACT_EMAIL)

const h2 = { fontSize: 19, fontWeight: 900, color: 'var(--text)', margin: '28px 0 8px', scrollMarginTop: 16 }
const p = { fontSize: 15, fontWeight: 500, lineHeight: 1.7, color: 'var(--text)', margin: '0 0 10px' }
const ul = { margin: '0 0 10px', paddingLeft: 22, fontSize: 15, fontWeight: 500, lineHeight: 1.7, color: 'var(--text)' }

export default function Privacy({ loggedIn, dark, setDark }) {
  return (
    <PublicShell loggedIn={loggedIn} dark={dark} setDark={setDark} width={680}>
      <h1 style={{ fontSize: 28, fontWeight: 900, color: 'var(--text)', lineHeight: 1.2, marginBottom: 6 }}>Privacy</h1>
      <p style={{ ...p, color: 'var(--textM)', fontWeight: 700 }}>Last updated {UPDATED}</p>

      <div style={{ ...quietCard, padding: '14px 16px', margin: '14px 0 4px' }}>
        <div style={{ fontSize: 13, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--textM)', marginBottom: 6 }}>The short version</div>
        <ul style={{ ...ul, marginBottom: 0 }}>
          <li>We keep what is needed to run your practice: your account, your results and your study plan.</li>
          <li>Your mentor (the teacher who looks after your progress) can see them.</li>
          <li>{ADS_LIVE
            ? 'We do not sell your information. Google ads load only on pages with something to read, and only if you tap "Allow ads".'
            : ADSTERRA_LIVE
              ? 'We do not sell your information. The home page can show one ad from Adsterra, and only if you tap "Allow ads".'
              : 'We do not sell your information, and no advertising or tracking code runs on this site.'}</li>
          <li>The weekly league is optional. If you join, other students see only a league name, your buddy and your weekly XP. Friends are optional too, and a friend sees nothing more. Chat between friends is off until you turn it on.</li>
          <li>You can delete your account yourself at any time, and ask us to correct your information.</li>
        </ul>
      </div>

      <h2 style={h2}>What we keep</h2>
      <ul style={ul}>
        <li><b>Your account:</b> your name, your email address and your password. The password is stored scrambled by our sign-in service, so nobody at ELLTPulse can read it. If you sign in with Google we receive your name and email address from Google.</li>
        <li><b>Your practice:</b> your answers, scores and band estimates, the essays you write and the AI feedback on them, the date and time of each attempt, your Daily 5 results, and your lessons (which ones you finished, how you scored, and which ideas you got wrong). XP and levels are worked out from these results.</li>
        <li><b>Your study plan:</b> the plan you chose, its start date, your session times and time zone, whether you want reminder emails, your exam date if you add one, and which sessions you have finished.</li>
        <li><b>Your buddy:</b> the picture you build for your profile (which animal, colours and extras you chose). It is saved in your account, and your mentor sees it next to your name.</li>
        <li><b>Your weekly league entry, only if you join:</b> the league name you choose, your buddy picture, your XP for the week (worked out from your saved results), the league you are in, and how many weeks in a row you earned no XP. If you report someone's name we keep that report, with the name, the reason and that it came from you. You are not in the league unless you join, and you can leave at any time, which deletes your entry and any reports about your name.</li>
        <li><b>Your friends, only if you use them:</b> who your friends are, the friend requests you sent or received that nobody has answered yet, the students you blocked, and whether you let other students send you requests. These are kept as account numbers with the time they were made: no names, no messages. Leaving the league deletes your friends, your requests and your blocks (a block someone placed on you is deleted when they leave, or when you delete your account).</li>
        <li><b>Your chats with friends, only if you turn chat on:</b> whether chat is on for you (and whether the team turned it off for your account), the messages you write to a friend and the ones they write to you with the time each was sent, and when you last opened each chat, so that the site can show you a new message. A message is text only, and we keep the newest 100 for each friend: older ones are deleted as new ones arrive. If you report a chat we keep the report: the reason, that it came from you, and a copy of the last 12 messages in that chat so that the owner can see what you saw. A chat is deleted when you remove the friend or block them, when either of you leaves the league, and when either of you deletes an account. Turning chat off does not delete your messages: it hides the chats from both of you until you and your friend both turn chat on again.</li>
        <li><b>Messages from your mentor:</b> notes and emails your mentor sends you through the site.</li>
        <li><b>Your email choices:</b> the day your welcome email was sent, and whether you unsubscribed from progress emails. Both are kept on your account so that we never send the welcome twice and never email you after you unsubscribe.</li>
        <li><b>If you buy the full course:</b> that you paid, the amount, the date and the payment provider's reference for the payment. That is all we keep: your card details never reach us.</li>
      </ul>
      <p style={p}>We do not ask for your location or your contacts. If you buy the full course you pay on the payment provider's own page, not ours. We do not keep recordings of your voice: speaking practice turns your speech into text using your browser's own speech recognition, and only the text reaches us. In some browsers (Chrome, for example) the browser itself sends your voice to its maker to do this. That happens outside ELLTPulse.</p>

      <h2 style={h2}>Who can see it</h2>
      <ul style={ul}>
        <li><b>You,</b> always, on your Progress page.</li>
        <li><b>Mentors.</b> A mentor can see your name, email address, buddy, study plan, results (including written answers and feedback), how often you practise, and whether you have the full course (if you paid, how much and when). They can write you notes, send you emails, and open the full course for you as a gift. When you sign up the sign-up page tells you this.</li>
        <li><b>The site owner.</b> The person who runs ELLTPulse can see everything a mentor can, and also when you joined, when you last signed in, how you signed up and whether you confirmed your email address. They use it to see how the site is doing, to answer you when you write to us and to keep accounts safe. They can email you, give you the full course, block an account that is being misused and delete an account when its owner asks. They can also keep a private note on an account, for example that you asked to stop the emails. Nobody else sees those notes, and you do not see them either. If you join the weekly league, the owner can also see which account is behind your league name, so that a report about a name can be dealt with, and can reset a name that breaks the rules or take someone out of the league.</li>
        <li><b>Other students in the weekly league, only if you join.</b> They see your league name, your buddy picture, this week's XP and your place on the board. They never see your real name, your email address, your scores or your answers, and nobody can find your account from your league name. A student can report a name, and the site owner reads the report. Who sent a report is not shown to the student it is about.</li>
        <li><b>Your friends in the league, if you add any.</b> A friend sees exactly what any student in the league sees: your league name, your buddy picture, your league and this week's XP. Nobody else can see who your friends are, who asked you to be a friend, or who you blocked, and a student you blocked is not told. Friends do not appear in the Admin area, and a request cannot be sent to you if you switch requests off. Like all the data on the site, the friends tables are held in our database, which only the person who runs the site can open.</li>
        <li><b>Your friend, in a chat you both turned on.</b> Only you and your friend can read a chat. Other students, mentors and the Admin area cannot browse chats, and the site has no screen for reading them. Chats are not end-to-end encrypted: like all the data on the site they are held in our database, which only the person who runs the site can open. We do not read chats. If a student reports a chat, the site owner reads the copy of the last 12 messages that comes with the report. The student who was reported is not told who reported them. The owner can turn chat off for a student who breaks the rules, and can see which students have it turned off.</li>
        <li><b>The companies that run the site for us.</b> Supabase stores the database and handles sign-in. Vercel and Cloudflare serve the website and keep ordinary server logs (such as your IP address and the pages you open) to keep the site secure and running. The site's typefaces are stored on the site itself, so opening a page does not send your address to a font company. Google provides the AI that gives feedback on writing and speaking (it receives the question and your answer, not your name or email address; <Link to="/ai" style={{ color: 'var(--blueT)', fontWeight: 800 }}>how we use AI</Link> has the details), sends our emails, and signs you in if you choose Google.</li>
        <li><b>The payment provider, if you buy the full course.</b> The one-time payment is handled by Stripe, Paystack or Flutterwave. You type your card details on their page, not ours. They also receive a private account number for you, so we can match the payment to your account, and Paystack and Flutterwave receive your email address because they need one. They keep the payment records their own rules require, and they have their own privacy policies.</li>
        {ADS_LIVE && <li><b>Google, if you allow ads.</b> Only if you tap "Allow ads" on a page that can show them, Google's ad code runs in your browser and Google receives what any website receives from a browser (your IP address, your browser type and the address of the page). <a href="#google-ads" style={{ color: 'var(--blueT)', fontWeight: 800 }}>Ads from Google</a> has the details.</li>}
        {ADSTERRA_LIVE && <li><b>Adsterra, if you allow ads.</b> Only if you tap "Allow ads" on the home page, Adsterra's ad code runs in your browser and Adsterra receives what any website receives from a browser (your IP address, your browser type and the address of the page). <a href="#adsterra" style={{ color: 'var(--blueT)', fontWeight: 800 }}>Ads from Adsterra</a> has the details.</li>}
        <li><b>Nobody else.</b> We do not sell or rent your information, and we do not give advertisers your name, your email address, your results or your answers.</li>
      </ul>

      <h2 style={h2}>Cookies and storage on your device</h2>
      <p style={p}>We use your browser's storage only for things you would expect: keeping you signed in, remembering light or dark theme, your daily goal, a DET timer, lessons that could not be sent yet (for example because you had no connection), which wait on your device until they can be, a note of the payment you started (if you buy the full course), kept for up to a day so we can check on it if you close the page before coming back, which units you have already watched the ad for (if the site shows a short ad before new units), and (if you play the Daily 5 without an account) which days you played, so the page can show your result and streak. A few other small things are kept too, such as your unfinished answers in a practice test. {ADS_LIVE
        ? 'We set no cookies of our own and we do not run analytics scripts from other companies. The only advertising code that can ever load is Google\'s: only on pages with something to read, and only if you tap "Allow ads". It can set its own cookies, which are described under Ads from Google below.'
        : ADSTERRA_LIVE
          ? 'We set no cookies of our own and we do not run analytics scripts from other companies. The only advertising code that can ever load is Adsterra\'s: only on the home page, and only if you tap "Allow ads". It can set its own cookies, which are described under Ads from Adsterra below.'
          : 'We set no cookies of our own, we do not use advertising or tracking cookies, and we do not run analytics scripts from other companies.'} We do count visits with a small counter of our own, which uses no cookies and keeps nothing on your device (see <a href="#visits" style={{ color: 'var(--blueT)', fontWeight: 800 }}>Counting visits</a>). Every item is listed, with how long it is kept, on the <Link to="/cookies" style={{ color: 'var(--blueT)', fontWeight: 800 }}>cookies and storage</Link> page. Clearing your browser data removes all of this from your device. The site also keeps copies of its own pages, scripts and pictures in your browser, so that it opens quickly and still opens when your connection drops. Those are the same files every visitor gets, with nothing from your account in them.</p>

      <h2 id="visits" style={h2}>Counting visits</h2>
      <p style={p}>We count how many times the site is opened, so the person who runs it can see whether it is growing and which pages help. The count is made by a small piece of our own code, not by an analytics company, and nothing about it is sent to anyone else. Each time a page opens, your browser tells our server a few plain facts: which kind of page it was (for example "Learn" or "Daily 5", never the exact lesson, test or article), whether you came from another website such as Google or Facebook (only that website's name, never the page), whether you are on a phone, tablet or computer, whether you are signed in, and whether you opened the installed app. If the link you followed carried a label, such as ?src=fb-post-3, that label is counted too. The server adds one to the day's totals, together with your country, which it works out from your connection while the request arrives.</p>
      <p style={p}>It does not write down your IP address, your browser's name, your name or anything else that says who you are. It sets no cookie and keeps nothing on your device. What is stored is only whole numbers, such as "412 visits on this day, 37 from Google, 18 from Nigeria", and a number cannot be traced back to you. Nothing is counted if your browser sends "Do Not Track" or "Global Privacy Control", or for robots, or for the pages only staff use. The companies that run the site (above) keep their own ordinary server logs, as every website host does.</p>

      <h2 id="sponsors" style={h2}>Sponsored links</h2>
      <p style={p}>{sponsorIsOn
        ? 'Some pages show one link marked "Sponsored" from a sponsor we deal with directly.'
        : 'Right now there are no sponsored links. If we add one, it will be marked "Sponsored".'} It is an ordinary link: it does not know who you are, we do not give the sponsor any information about you, and no advertising network is involved. If you click it you leave ELLTPulse, and the sponsor's own site has its own privacy rules. Sponsored links never appear on practice or exam screens.</p>

      <h2 id="ads" style={h2}>Ads before a new unit</h2>
      <p style={p}>If the site's owner switches them on, you see one short ad before you start each new unit. Never before Unit 1, and never in the middle of a lesson, a practice test or an exam. The ad is marked "Advertisement" and is a picture, a video or a few lines chosen by the site's owner. Mentors and anyone who has bought the full course do not see it. No advertising network is involved: we do not load scripts from advertisers, we do not tell anyone who you are, and we do not share your results with them. The picture or video may be stored on the advertiser's own website, which can then see that your browser asked for it (your IP address, as with any picture on the web). If you tap the ad you leave ELLTPulse, and the advertiser's own site has its own privacy rules. So that you are not shown the same ad twice, your browser keeps a short list of unit names on your device. Nothing about it is sent to us. This ad is separate from the Google ads described next, which are never shown before a unit.</p>

      <h2 id="google-ads" style={h2}>Ads from Google</h2>
      {ADS_LIVE ? (<>
        <p style={p}>Pages with something to read, such as the Learning Library, can show ads from Google AdSense, which help keep ELLTPulse free. They are never shown on practice, lessons, exams, the Daily 5, the sign-in screen, or the pages about privacy, cookies and the terms.</p>
        <p style={p}><b>You decide.</b> The first time you open a page that can show ads, a box asks whether you allow them. Until you tap "Allow ads", none of Google's ad code is loaded, and the site works the same if you tap "No thanks". Your answer is kept on your device (the <Link to="/cookies" style={{ color: 'var(--blueT)', fontWeight: 800 }}>cookies and storage</Link> page lists it as <b>ellt-consent</b>). "Cookie settings" at the bottom of every page lets you change it. If you change it from yes to no, the page reloads so that Google's code is gone.</p>
        <p style={p}>If you allow ads, Google and the companies that work with it use cookies and similar identifiers to show ads and to measure them, and they can show ads based on your earlier visits to this site and to other websites. Google receives what any website receives from a browser: your IP address, your browser type and the address of the page. We do not give Google your name, your email address, your results or your answers. Google has its own privacy rules, which apply to what it does.</p>
        <p style={p}>To opt out of personalised ads, use <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--blueT)', fontWeight: 800 }}>Google's Ads Settings</a> or <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--blueT)', fontWeight: 800 }}>aboutads.info</a>. Google explains how it uses information from sites like this one on its <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--blueT)', fontWeight: 800 }}>partner sites page</a>.</p>
      </>) : (<>
        <p style={p}>ELLTPulse is connected to Google AdSense, Google's advertising service, so that pages with something to read can show Google ads in the future. Right now that is switched off: <b>no Google ad code is loaded or run on any page</b>, no Google advertising cookies are set, and nothing about Google ads is stored on your device.</p>
        <p style={p}>Before it is switched on, this page and the cookies page will be updated, and a box will ask whether you allow ads. Until you say yes, none of Google's ad code will load. Google ads would never be shown on practice, lessons, exams, the Daily 5, the sign-in screen, or the pages about privacy, cookies and the terms.</p>
      </>)}

      {ADSTERRA_LIVE && (<>
        <h2 id="adsterra" style={h2}>Ads from Adsterra</h2>
        <p style={p}>The home page can show one ad from Adsterra, an advertising company, which helps keep ELLTPulse free. It is never shown on practice, lessons, exams, the Daily 5, the Learning Library, the sign-in screen, or the pages about privacy, cookies and the terms. It is never shown to someone who is signed in, and never in the ELLTPulse Android app.</p>
        <p style={p}><b>You decide.</b> On the home page a small box asks whether you allow the ad, with two equal buttons: "Allow ads" and "No thanks". Until you tap "Allow ads", none of Adsterra's ad code is loaded, and the site works the same if you tap "No thanks". If your browser sends "Global Privacy Control", we treat that as "No thanks" and do not ask. Your answer is kept on your device (the <Link to="/cookies" style={{ color: 'var(--blueT)', fontWeight: 800 }}>cookies and storage</Link> page lists it as <b>ellt-consent</b>). "Cookie settings" at the bottom of every page lets you change it. If Adsterra's code has loaded and you change it from yes to no, or move on from the home page, the page starts again so that the code is gone.</p>
        <p style={p}>If you allow the ad, Adsterra and the companies that work with it can use cookies and similar identifiers to show the ad and to measure it. Adsterra receives what any website receives from a browser: your IP address, your browser type and the address of the page. We do not give Adsterra your name, your email address, your results or your answers. Adsterra has its own privacy rules, which apply to what it does: <a href="https://adsterra.com/privacy-policy-managed/" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--blueT)', fontWeight: 800 }}>Adsterra's privacy policy</a>.</p>
      </>)}

      <h2 style={h2}>Emails</h2>
      <p style={p}>We email you for sign-up confirmation and password resets, for messages from your mentor, for the occasional news or note from the site owner (a new unit, a change that affects you), and (if you leave it switched on) for a daily study reminder. You can switch the reminders off any time in <b>Edit My Plan</b>.</p>
      <p style={p}>We also send a few progress emails: one welcome email soon after you join, a short note if you have not practised for three days, a week or two weeks (never more than three in a row, and none once you are practising again), and a summary on Monday after a week in which you practised. You get at most one study email a day. Every progress email has an <b>Unsubscribe</b> link that works in two taps, and nobody can unsubscribe you by opening the link: you have to press the button on the page it opens. Unsubscribing does not stop sign-in and password emails, and daily plan reminders are controlled separately in <b>Edit My Plan</b>. Mentors do not receive these emails. The occasional news email has the same <b>Unsubscribe</b> link, and it is never sent to an address that has not been confirmed or that has already unsubscribed.</p>

      <h2 style={h2}>How long we keep it</h2>
      <p style={p}>We keep your information while you have an account. You can delete your account yourself at any time, on the <Link to="/delete-account" style={{ color: 'var(--blueT)', fontWeight: 800 }}>delete your account</Link> page (it is also in the account menu). That removes your account and everything kept on it, straight away: your results, your study plan, your buddy, your weekly league entry and the reports you sent or that were about you, your email choices and any note a mentor or the site owner saved. The site owner's private history of changes keeps only a short line that an account was deleted, with the day it was created and a private account number: never your name or email address. The record of a payment goes with the account too, except that if the law requires payment records to be kept for longer, we keep only what it requires. The routine backups our database provider makes can hold a copy for a short while longer, and we cannot edit them.</p>

      <h2 style={h2}>Your choices</h2>
      <ul style={ul}>
        <li><Link to="/delete-account" style={{ color: 'var(--blueT)', fontWeight: 800 }}>Delete your account</Link> yourself, or ask to see or correct what we hold about you.</li>
        <li>Switch off reminder emails in <b>Edit My Plan</b>, and unsubscribe from progress emails with the link at the bottom of any of them.</li>
        <li>Leave the weekly league whenever you like, on the league page. Your league name, your friends, your chats, your friend requests and your blocks are deleted, and your lessons, results and XP stay.</li>
        <li>Remove a friend, take back a request, block a student or switch friend requests off whenever you like, on the Friends tab of the league page.</li>
        <li>Turn chat on or off whenever you like, on the Chat tab. Remove a friend to delete your chat with them, and report a friend's messages if they upset you.</li>
        <li>Sign out, or clear your browser data, to remove ELLTPulse from a shared device.</li>
      </ul>

      <h2 style={h2}>Age</h2>
      <p style={p}>ELLTPulse is for people aged 13 and over. If you are younger, please do not create an account.</p>

      <h2 style={h2}>Who we are</h2>
      <p style={p}>ELLTPulse is an independent study tool. It is not affiliated with, or endorsed by, Oxford, Cambridge, IELTS, Duolingo, Pearson, TOEFL or any exam board. Those names are used only to describe the kind of practice you can do here. The Daily 5 questions are our own. The <Link to="/disclaimer" style={{ color: 'var(--blueT)', fontWeight: 800 }}>exam disclaimer</Link> says where our material comes from, and the <Link to="/terms" style={{ color: 'var(--blueT)', fontWeight: 800 }}>terms of use</Link> say how to use the site.</p>

      <h2 id="contact" style={h2}>Contact</h2>
      <p style={p}>{CONTACT
        ? <>For any question about your information, to ask for it to be corrected, or to have your account deleted if you cannot log in, write to <a href={`mailto:${CONTACT}`} style={{ color: 'var(--blueT)', fontWeight: 800 }}>{CONTACT}</a>.</>
        : 'Our contact address is being set up. Until it is shown here, ask your mentor, who can pass your request on to us.'}</p>

      <h2 style={h2}>Changes</h2>
      <p style={{ ...p, marginBottom: 0 }}>If we change what we collect or who we share it with, we will update this page and the date at the top.</p>
    </PublicShell>
  )
}
