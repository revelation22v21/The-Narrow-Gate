# The Narrow Gate website handoff

Give this file and the extracted media kit to the bot working on the site. Paths below are relative to the root of the kit. This brief defines the brand and the first page layout. Use site copy, links, and contact details supplied by the owner.

## Build the homepage

1. Inspect the target site and its project instructions. Reuse its framework, routing, and components. If the folder is empty, start with one static page and a stylesheet.
2. Use **The Narrow Gate** as the name. Put the flat-topped mark in a simple header or home link. If the site only has a homepage, keep the header quiet.
3. Build a full-width hero. On desktop, use the dark stone doorway with the opening on the right and place the headline in the calm area on the left. On phones, use the mountain image. Place the title in the dark area above the trail and keep the distant gate, uphill path, and traveler in view. Preserve the source aspect ratio, and test how the hero crops before committing to a fixed height.
4. Use the brand name as the page’s H1. Build the text in HTML so it stays readable, selectable, and accessible. Add the scripture line below the title or as its own short section if the owner wants the verse on the site.
5. Place any About, contact, or social links supplied by the owner below the hero or in the footer. Keep the homepage sparse enough for the imagery to carry it.

## Brand and layout

- The mood is strong, quiet, and hopeful. The imagery is nearly black, with a little warm light at the gate. Use broad negative space and one clear focal point per screen.
- Start with charcoal `#0A0A0A`, warm white `#F3EDE4`, muted warm gray `#BDB1A2`, and a small amount of muted gold `#C7A475` for details. Use white or warm white for body copy on charcoal.
- Use Georgia or the site's restrained serif for display text and its system sans-serif for navigation and body copy. Use the supplied outlined SVG when the exact wordmark is needed.
- The flat-topped gate is the primary mark. Pointed and arched are alternate editions. Use a single shape consistently across a page. Keep the SVG proportions and the four panes intact.
- Use clean alignment, minimal navigation, and steady type. The faint stone texture and the light in the artwork provide the visual depth.

## Assets

| Asset | Use |
| --- | --- |
| `Web/Hero-Desktop.jpg` | Approved warm stone threshold, 1600 × 900, with room for a heading on the left |
| `Web/Hero-Phone.jpg` | Dark mountain ascent, 900 × 1950, with room for a heading in the upper half |
| `Web/Mark-Flat.svg` | Flat four-pane gate for the home link and SVG favicon |
| `Web/Share-1200x630.jpg` | Social share image with the flat wordmark |
| `Logos/Flat-White.svg` | Exact primary logo and serif wordmark, with outlined lettering |
| `Logos/Pointed-White.svg` and `Logos/Arched-White.svg` | Alternative wordmarks |
| `Logos/*-White-Transparent.png` and `Logos/*-On-Black.png` | Raster logo exports, 2048 × 2048 |
| `Media/X-Headers/` and `Media/Phone/` | Four editions each with logo and scripture, logo only, scripture only, and artwork only |
| `Media/Desktop/` and `Media/Social/` | Desktop, square post, and story designs with all three marks |
| `Media/Alternate-Logo-Edits/` | Pointed and arched editions for X and phones |

Use the plain files from `Web/` behind live site content. Keep the pre-lettered images for sharing and wallpaper downloads. For an HTML hero image, use responsive sources and give the hero dimensions so it can lay out before the image loads. If the text already explains the hero and the image is decorative, use empty alt text. If the image is published as artwork, describe it briefly, such as “A narrow trail climbs a dark mountain toward a small illuminated gate.”

## Scripture

Suggested excerpt for the site and the campaign artwork.

> For the gate is narrow and the way is hard that leads to life

Matthew 7:14, ESV. [Read Matthew 7:13–14](https://www.esv.org/verses/Matthew%207%3A13-14/)

## Check before handoff

- Review the homepage at roughly 360 px, 768 px, and 1440 px wide. Check that the title clears the light, the mobile trail remains visible, and the page has no horizontal scroll.
- Check keyboard navigation, focus visibility, and text contrast. Give each link a label that describes where it goes.
- Use the SVG mark for the favicon and the supplied 1200 × 630 image for link previews. Give the homepage a descriptive title and use the owner's confirmed description and public URL in metadata.
- Run the project's normal checks. In the handoff, list what was built and any remaining copy or links the owner needs to provide.
