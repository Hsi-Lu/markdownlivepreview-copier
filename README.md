# markdownlivepreview-copier

A Tampermonkey userscript that adds a floating copy button to [Markdown Live Preview](https://markdownlivepreview.com/).

Click the blue clipboard button and the rendered preview is copied as if you had selected all of it. A toast confirms the copy.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/).
2. Open `markdownlivepreview-copier.user.js` in a browser with Tampermonkey enabled, then install it.
3. Reload [Markdown Live Preview](https://markdownlivepreview.com/). The clipboard button sits at the bottom right.

Pasting into a rich editor keeps headings, lists, links, tables, and the other formatting. The site's own Copy button still copies the Markdown source.

`fabPosition` at the top of the script can be `top-left`, `top-right`, `bottom-left`, or `bottom-right`. Set `showNotification` to `false` to hide the toast.
