import type { ScannerSite } from "./ScannerPage";

// RiftCompare's words, cards and screens for the scanner page. Facts are the app's own App Store text (scanner-ios/store/listings.json); the cards
// are our own copies of the card pictures (public/card-art).
export const SCANNER: ScannerSite = {
  site: "RiftCompare",
  h1: "Riftbound card scanner",
  lead: "Point your iPhone at a Riftbound card. It finds the exact printing and shows today's shop price where you live.",
  now: { href: "/scan", label: "Try the web scanner now" },
  tour: "From a pile of cards to a finished set",
  steps: [
    { title: "Point it at a card", body: "One card after another, with a running total. When two printings look alike, it asks you.", screen: "scan", alt: "The scan screen: Ahri, Nine-Tailed Fox, found and priced" },
    { title: "Keep what you scan", body: "Your copies and what they are worth, in your own country's prices. Export them as a spreadsheet any time.", screen: "collection", alt: "The collection screen: cards, their prices and their total" },
    { title: "Finish your sets", body: "See how much of each set you own, what is missing and what the rest would cost today.", screen: "sets", alt: "The sets screen: each set with how many of its cards are owned" },
    { title: "Find any printing", body: "Showcase, alternate art and plain are told apart, each with its own price.", screen: "search", alt: "The search screen: many printings of Ahri, each with its price" },
  ],
  cards: [
    { name: "Jinx, Demolitionist", img: "/card-art/ogn-030-298-a950851d30719a71-320w.webp" },
    { name: "Ahri, Alluring", img: "/card-art/ogn-066-298-70bfb0947f0b5a65-320w.webp" },
    { name: "Yasuo, Remorseful", img: "/card-art/ogn-076-298-80c288cbc1076eb6-320w.webp" },
    { name: "Viktor, Innovator", img: "/card-art/ogn-117-298-6571072a195d89f4-320w.webp" },
    { name: "Lux, Illuminated", img: "/card-art/ogs-006-024-a3ffd276b66a527a-320w.webp" },
    { name: "Annie, Fiery", img: "/card-art/ogs-001-024-b16eaa0d19c29c7a-320w.webp" },
    { name: "Garen, Rugged", img: "/card-art/ogs-007-024-52d2042994109c78-320w.webp" },
    { name: "Volibear, Furious", img: "/card-art/ogn-041-298-1cd15469f14ff3bc-320w.webp" },
    { name: "Lee Sin, Ascetic", img: "/card-art/ogn-078-298-c56d7dd504485d89-320w.webp" },
    { name: "Teemo, Strategist", img: "/card-art/ogn-121-298-367d5429a4b1b958-320w.webp" },
    { name: "Master Yi, Unstoppable", img: "/card-art/unl-059-219-daef4f85c715ec64-320w.webp" },
    { name: "Leona, Zealot", img: "/card-art/ogn-079-298-7de47b5308608c06-320w.webp" },
    { name: "Sett, Brawler", img: "/card-art/ogn-164-298-1d3fea98dcb52839-320w.webp" },
    { name: "Kai'Sa, Survivor", img: "/card-art/ogn-039-298-848e1020bc1f1bbc-320w.webp" },
  ],
  cardsTitle: "Real shop prices, in six markets",
  cardsBody: "The US, Australia, the UK, Europe, Canada and Singapore. Every price stays in the shop's own currency.",
  free: ["Unlimited scans", "No account and no subscription", "Your whole collection, with its value", "Progress on every set", "Spreadsheet export", "Cards are read on your phone; a picture is sent for a second look only if you say yes"],
  faq: [
    ["When can I get it?", "The iPhone app is built and is not in the App Store yet. The download button will show on this page the day it is. It is for iPhone only for now."],
    ["Can I scan a card today?", "Yes, in your browser, on any phone. The web scanner reads five cards a day with a free RiftCompare account. The app will have no limit and no account."],
    ["Where do the prices come from?", "From the shops RiftCompare reads in your country, each in its own currency. The app gets a fresh list from RiftCompare."],
    ["Does it work without a signal?", "Yes, for scanning. The card list is kept on your phone, and the card is read there."],
  ],
  screens: "2 January 2027",
  credit: "RiftCompare was created under Riot Games' \"Legal Jibber Jabber\" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.",
};
