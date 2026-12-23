// A single self-contained print. Reuse the treeline and tile the grain at a fixed resolution.
export const landscape = `<svg viewBox="0 0 800 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs>
  <linearGradient id="sky" x2="0" y2="1">
    <stop stop-color="#d9ded9"/><stop offset=".48" stop-color="#fff0d6"/><stop offset="1" stop-color="#efd5b3"/>
  </linearGradient>
  <linearGradient id="water" x2=".12" y2="1">
    <stop stop-color="#f6e4c4"/><stop offset=".45" stop-color="#aababa"/><stop offset="1" stop-color="#476778"/>
  </linearGradient>
  <linearGradient id="haze" x2="0" y2="1">
    <stop stop-color="#728994"/><stop offset="1" stop-color="#e4dcca"/>
  </linearGradient>
  <linearGradient id="sun" x2="0" y2="1">
    <stop stop-color="#e74624"/><stop offset="1" stop-color="#fc7540"/>
  </linearGradient>
  <filter id="noise"><feTurbulence type="fractalNoise" baseFrequency=".66" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
  <pattern id="grain" width="160" height="160" patternUnits="userSpaceOnUse">
    <rect width="160" height="160" filter="url(#noise)" opacity=".36"/>
  </pattern>
  <path id="pine" d="M-1 2v-16l-14 5 6-7-4 1 5-6-8 3 9-11-5 2 7-10-6 2 7-11-4 1 5-9-2 1 5-20 3 15-1-1 4 9-3-1 6 11-5-3 7 13-6-4 9 13-7-2 10 12-10-4 6 8-12-6V2Z"/>
  <g id="grove">
    <use href="#pine" transform="translate(0) scale(.74 1)"/><use href="#pine" transform="translate(12) scale(.51 .72)"/>
    <use href="#pine" transform="translate(19) scale(.63 .84)"/><use href="#pine" transform="translate(30) scale(.6 1.16)"/>
    <use href="#pine" transform="translate(39) scale(.7 .69)"/><use href="#pine" transform="translate(48) scale(.5 .92)"/>
    <use href="#pine" transform="translate(58) scale(.73 .74)"/><use href="#pine" transform="translate(71) scale(.75 1.26)"/>
    <path d="M-5 0v-23l76-7V0Z"/>
  </g>
  <g id="woods">
    <use href="#grove"/><use href="#grove" x="75"/><use href="#grove" x="150"/>
    <use href="#grove" x="225"/><use href="#grove" x="300"/><use href="#grove" x="375"/>
  </g>
  <path id="bird" d="M0 0q9-2 15 5Q21-4 35-5 23-1 16 9 10 3 0 0"/>
  <path id="glint" d="M0 0l156 1-65 1 54 2-110-1 33-2Z"/>
</defs>
<path fill="url(#sky)" d="M0 0h800v1000H0z"/>
<circle fill="url(#sun)" cx="466" cy="346" r="153"/>
<g fill="#ffedd1">
  <path d="M0 317l206-8 46 6 163 5-199 2 83 5L0 333ZM800 365l-120-9-86 9-110 5 231 1-143 6 228 1Z"/>
  <path d="M0 352l357-3-70 4H0zm800-12-249 3 249 2zm0 66-412 2 223 5-54 3h243z"/>
</g>
<g fill="#192f3d">
  <use href="#bird" transform="translate(187 285) rotate(-8) scale(1.28)"/>
  <use href="#bird" transform="translate(237 255) rotate(12) scale(.75)"/>
  <use href="#bird" transform="translate(260 292) rotate(-14) scale(.52)"/>
  <use href="#bird" transform="translate(289 267) scale(.42)"/>
  <use href="#bird" transform="translate(148 309) rotate(20) scale(.56)"/>
</g>
<path fill="url(#haze)" d="M0 428 101 406 166 425 219 409 243 412 277 399 318 440 349 437 390 459 457 420 480 414 510 381 526 393 544 389 595 440 687 388 800 414V620H0Z"/>
<path fill="#f7e5c7" d="m391 459 66-39 23-6 30-33-14 34 14-10-16 27 48-32-9 15 30 29-27-20-9 9-7-6-35 28 4-18-24 11 12-22-33 21 5-9Z"/>
<path fill="#8298a0" d="M800 345 757 350 711 391 682 396 627 443 595 451 535 486 503 484 395 525 297 542 269 578H800Z"/>
<path fill="#aeb9b6" d="m800 366-57 30-13 19-21 12-10 27 21-20-10 20 60-67ZM713 395l-44 31-11 22-57 30 80-34z"/>
<path fill="#627e8c" d="M0 334 64 353 121 413 170 427 228 479 263 484 327 523 384 537 467 580H0Z"/>
<path fill="#f5e6ce" opacity=".74" d="M0 465l145 10 31 8 210 4-255 5 210 17 118 3 107-4 234 8-391 12-241-26L0 498Z"/>
<path fill="#4b6777" d="M800 419 759 433 698 474 647 482 616 504 565 527 547 527 507 550 443 558 402 580H800Z"/>
<g fill="#334f61">
  <use href="#woods" transform="matrix(.76 .25 0 .23 0 472)"/>
  <path d="M0 462 201 528 310 562 418 582H0Z"/>
</g>
<path fill="url(#water)" d="M0 579h800v421H0z"/>
<g fill="#233f51">
  <use href="#woods" transform="matrix(.75 -.17 0 .4 486 603)"/>
  <path d="M800 507 660 547 481 589 414 603 622 608l-42 6 220-3Z"/>
</g>
<g fill="#193749">
  <use href="#woods" transform="matrix(.81 .29 0 .49 -50 507)"/>
  <path d="M0 507 245 609 337 632 393 641 273 644l25 6-298 3Z"/>
</g>
<g fill="#ffe8c2">
  <use href="#glint" x="291" y="602"/><use href="#glint" x="434" y="614"/><use href="#glint" x="362" y="619"/>
  <use href="#glint" x="395" y="629"/><use href="#glint" x="360" y="638"/><use href="#glint" x="410" y="655"/>
  <use href="#glint" x="354" y="662"/><use href="#glint" x="382" y="675"/><use href="#glint" x="414" y="699"/>
  <use href="#glint" x="327" y="707"/><use href="#glint" x="353" y="732"/><use href="#glint" x="443" y="749"/>
  <use href="#glint" x="252" y="763"/><use href="#glint" x="486" y="805"/><use href="#glint" x="336" y="831"/>
</g>
<g fill="#395769" opacity=".6">
  <path d="M0 653h305l-85 8 51 5-120 8 78 9-229 6Zm800-42H585l48 6-74 5 158 4-44 7h127Z"/>
  <use href="#glint" x="544" y="671"/><use href="#glint" x="174" y="698"/><use href="#glint" x="104" y="743"/>
  <use href="#glint" x="528" y="765"/><use href="#glint" x="229" y="784"/><use href="#glint" x="314" y="887"/>
</g>
<g fill="#132e3e">
  <path d="M374 714q51 8 105 0l-16 10h-71Zm39-2 3-15 6-6 7 6 3 15Z"/>
  <circle cx="422" cy="687" r="4"/><path d="m410 691 14-9 9 8Z"/>
  <path d="m426 700 42 33" stroke="#132e3e" stroke-width="2"/>
  <path d="M357 728h122l-70 3 37 3-34 2-20-6Z" opacity=".64"/>
</g>
<path fill="#d64a29" d="m411 715 5-18 6-5 11 10-7 1 4 11Z"/>
<g fill="#163448">
  <use href="#woods" transform="matrix(1 -.36 0 .95 544 734)"/>
  <path d="M800 613 595 701 498 738l174 8-77 13 205-4Z"/>
</g>
<g fill="#0e2737">
  <use href="#grove" transform="matrix(2.6 1.7 0 2.6 12 698)"/><use href="#pine" transform="translate(88 733) scale(2.5 4.6)"/>
  <use href="#grove" transform="matrix(1.8 .86 0 1.65 174 785)"/>
  <path d="M0 643 190 764 327 844 433 881 518 924 800 715V1000H0Z"/>
  <use href="#grove" transform="matrix(2.6 -1.6 0 2.2 610 860)"/>
  <use href="#pine" transform="translate(740 813) scale(3.2 4.8)"/>
</g>
<path fill="url(#grain)" d="M0 0h800v1000H0z"/>
</svg>`
