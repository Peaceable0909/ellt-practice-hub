import { createElement, lazy, useState } from 'react'

/**
 * A page that loads on its first visit (like React's lazy), with one difference: after `.preload()` has finished, it draws at once
 * without the "loading" step. The app preloads the page that was already written into the HTML, so that taking over from it is a
 * single swap and the page never goes blank in between.
 */
export default function lazyPage(load) {
  const Lazy = lazy(load)
  let ready = null
  function Page(props) {
    // Decided when this copy of the page first appears, so the page never changes type (and loses its state) halfway
    const [Loaded] = useState(() => ready)
    return Loaded ? createElement(Loaded, props) : createElement(Lazy, props)
  }
  Page.preload = () => load().then(mod => { ready = mod.default })
  return Page
}
