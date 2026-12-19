import { Page, P, UL, A } from './trust/Doc'

// What anyone sees at an address that does not exist. The Worker answers such addresses with this page and a real 404
// (worker/router.js), so a search engine does not list them, and a person is not left at a dead end.
export default function NotFound(props) {
  return (
    <Page {...props} title="We could not find that page"
      lead="The address may have a typo, or the page may have moved. These are the places people usually want.">
      <UL last>
        <li><A to="/">The home page</A></li>
        <li><A to="/play">Today's Daily 5: five quick questions, no account needed</A></li>
        <li><A to="/help">The help centre</A></li>
        <li><A to="/contact">Contact us</A>, if a link on this site brought you here</li>
        <li><A to="/today">Log in or create a free account</A></li>
      </UL>
      <P last>If you are sure the address is right, please tell us so that we can fix it.</P>
    </Page>
  )
}
