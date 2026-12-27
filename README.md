# Fyle

Websites for small businesses. Write one line about a business and see a website for it straight away. Edit it, download it, or ask the studio to finish it.

Fyle is a concept studio. The example businesses are made up.

## What is on the page

- **Make a website.** One line goes in. The name, city and opening time are picked out of it and used in the draft.
- **Examples.** Ten finished drafts in a filing drawer. Point at any folder and the top of its website slides out. On a phone, tap or swipe. The arrow keys work too.
- **Your website.** A small working site with a home section, what you offer, about, opening details and an enquiry form. Every word is editable. The editor changes colours (or takes your own), type, layout, mood, corners and the picture (or takes your own photo), and can add, hide and reorder sections. It has undo and redo, true desktop, tablet and phone widths, a full page view, and a download as one HTML file.
- **How it works.** The visitor's own draft goes from blueprint to words to design to finished site as they scroll.
- **What you get.** The same draft as a search result, a chat link and an enquiry in an inbox, plus this page's real load time.
- **Start a project.** Pick services and send the request with the draft attached. The form posts to Getform.
- **Themes.** Light, Dark, Beige, Brown, Nordic, Contrast, or follow the device. Each one recolours the whole site, folders included. Drafts keep their own colours.

## The AI reader

It is optional and loads only when asked for. MiniLM runs in the browser through Transformers.js and matches the meaning of the line with 13 kinds of business. If the browser has its own language model (Chrome's Prompt API), that suggests the words too. There is no API key, and the line stays on the device.

## Files

| File | Job |
| --- | --- |
| `index.html` | The page |
| `styles.css` | How the site looks |
| `drafts.js` | Turns a line into a website draft |
| `reader.js` | The optional AI reader |
| `index.js` | The drawer, the controls and the scroll scene |

Plain HTML, CSS and JavaScript, with no build step. Open `index.html`, or serve the folder with any static server.
