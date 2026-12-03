// One entry per plate in use.
// pos: where the plate is held when its picture box crops it, as CSS object-position does (0 keeps the left or top edge).
// strip: optional. Where the plate is held in the wide strip of a contents entry, when pos would crop its subject out.
// text: where the words go on a wide screen, always on the plate's dark ground.
//   v: top, middle or bottom lays the words on the plate, in the column of the measure that side names.
//      keep is the share of the plate's width its subject fills, counted from the side the plate is held on; the
//      words stop short of it.
//   v: foot stands the words below the picture, for a plate with no dark area large enough to hold them.
//      base is the share of the plate's height, counted from its lower edge, that may run on under the words.
//   small: on a narrow or an upright screen the words always leave the plate, and stand above or below the picture.
export const plates = {
  "16": { src: "16-caryatids-teal-cream.jpg", pos: [0, 0.35], text: { side: "right", v: "top", keep: 0.45, small: "below" }, gain: 1, fixed: true,
          alt: "Four caryatids holding up a temple porch, printed as a teal and straw halftone." },
  "20": { src: "20-coast-temple-rose-navy.jpg", pos: [1, 1], text: { side: "left", v: "foot", base: 0.25, small: "below" }, gain: 0.82,
          alt: "A ruined temple on a headland above the sea, printed as a rose and navy halftone." },
  "09": { src: "09-colonnade-red.jpg", pos: [0, 0.6], text: { side: "left", v: "foot", base: 0.08, small: "below" }, gain: 1,
          alt: "A curved colonnade in low sun, printed as a red and bone halftone." },
  "01": { src: "01-pantheon-dome-sepia.jpg", pos: [0.15, 0.2], text: { side: "left", v: "foot", base: 0.1, small: "below" }, gain: 1,
          alt: "The coffered dome of the Pantheon with light falling from its oculus, printed as a sepia halftone." },
  "13": { src: "13-aqueduct-violet.jpg", pos: [1, 1], text: { side: "left", v: "foot", base: 0.165, small: "below" }, gain: 0.9,
          alt: "An aqueduct crossing a plain at dusk, printed as a violet halftone." },
  "02": { src: "02-bronze-horse-sepia.jpg", pos: [1, 0.5], strip: [1, 0.73], text: { side: "left", v: "middle", small: "below" }, gain: 1,
          alt: "The head of a bronze horse, printed as a dark sepia halftone." },
  "08": { src: "08-athena-black-white.jpg", pos: [0, 0.4], text: { side: "right", v: "middle", small: "below" }, gain: 1,
          alt: "A marble head of Athena in a crested helmet, printed in black and bone." },
  "04": { src: "04-arch-in-mist-grey.jpg", pos: [0.85, 1], text: { side: "left", v: "foot", base: 0.1, small: "below" }, gain: 0.8,
          alt: "A ruined arch and cypresses in mist, printed as a slate halftone." },
  "06": { src: "06-cape-temple-navy-rose.jpg", pos: [0, 1], text: { side: "left", v: "foot", base: 0.26, small: "below" }, gain: 0.85,
          alt: "A temple on a cape at sunset, printed as a navy and rose halftone." },
  "03": { src: "03-horse-frieze-teal.jpg", pos: [0.5, 1], text: { side: "left", v: "top", small: "above" }, gain: 1, fixed: true,
          alt: "A relief of running horses, printed as a teal halftone." }
};
export const TEAL = { ink: "#0c4a61", ink2: "#0a3f53", ink3: "#07303f", ink4: "#051f29", paper: "#f6dea0", paper2: "#ecd08a", paperSoft: "#c9c79b", inkSoft: "#335a64", rim: "#1d7590" };
