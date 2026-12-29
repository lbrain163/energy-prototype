<template>
  <svg viewBox="0 0 400 160" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="turbine" x2=".4" y2="1"><stop stop-color="#7dcffd"/><stop offset="1" stop-color="#3678f6"/></linearGradient>
      <linearGradient id="cell" y2=".7" x2="1"><stop stop-color="#66dff9"/><stop offset="1" stop-color="#395fe6"/></linearGradient>
      <linearGradient id="tower"><stop stop-color="#fff"/><stop offset=".56" stop-color="#b6dfff"/><stop offset="1" stop-color="#679aff"/></linearGradient>
      <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#eaf5ff"/><stop offset="1" stop-color="#bddfff"/></linearGradient>
      <radialGradient id="pulse"><stop stop-color="#fcffff"/><stop offset="1" stop-color="#9af5ff" stop-opacity="0"/></radialGradient>
      <pattern id="mesh" width="16" height="12" patternUnits="userSpaceOnUse"><rect width="16" height="12" stroke="#eefcff" stroke-width="1.25"/></pattern>
      <g id="power-fan">
        <path d="M-1.5 0L-3.5 76Q0 78 3.5 76L1.5 0" fill="url(#tower)" stroke="#8fbaf5" stroke-width=".6"/>
        <g fill="url(#turbine)">
          <path id="blade" d="M-1 0C-2 -9 -5 -11 -4 -19L1 -46Q2 -49 2 -43L1 0Z"/>
          <use href="#blade" transform="rotate(120)"/><use href="#blade" transform="rotate(240)"/>
        </g>
        <circle r="5" fill="#5689fa"/><circle r="4" cx="-1" cy="-1" fill="#f6ffff"/><circle r="2" cx="-1" cy="-1" fill="#61bdff"/>
      </g>
      <g id="array">
        <path d="M26 8v28M52 19v27" stroke="#6995e1" stroke-width="3"/>
        <path d="M0 22L16-3 82 20 66 46 0 25Z" fill="#3b71df"/>
        <g transform="matrix(1 .36 -.64 1 16 -3)">
          <rect width="66" height="25" fill="url(#cell)"/>
          <rect width="66" height="25" fill="url(#mesh)" stroke="white" stroke-width="1.6"/>
        </g>
      </g>
      <g id="battery">
        <path d="M0 0l28 10v44L0 43Z" fill="#fbfeff" stroke="#c1dcff"/>
        <path d="M28 10l16-9v44l-16 9Z" fill="url(#turbine)"/>
        <path d="M0 0l16-8L44 1l-16 9Z" fill="#e5f6ff" stroke="white"/>
        <path d="M4 9l19 7M4 12l19 7M4 36l19 7M4 39l19 7" stroke="#b5d3fc" stroke-width="1.5"/>
        <path d="M15 17l-7 10 6 2-2 8 8-11-6-2Z" fill="#4278f8"/>
        <path d="M32 15l8-4m-8 7 8-4m-8 7 8-4" stroke="#4980e6" stroke-width="1.3"/>
      </g>
    </defs>
    <g opacity=".55" fill="#d8eaff">
      <path d="M31 126L31 98H50V74H57V101H67V89H83V58H93V81H105V73H122V92H138V65H152V117H315V49H323V68H334V89H340V61H358V100H372V76H380V126Z"/>
      <path d="M52 105L90 70L104 74L159 48L245 95L280 71L300 88L334 75L377 105Z" opacity=".6"/>
    </g>
    <g stroke="#97c8ff" stroke-width="1.2" stroke-linecap="round">
      <path d="M1 132H51L119 96H221L305 130H368L394 116M102 147L41 143M309 137H343L372 153M60 109L92 93H134"/>
      <path d="M6 117H35L71 98M263 78L336 110H398M349 145H387" stroke-dasharray="3 5"/>
    </g>
    <path d="M80 124L174 74L325 124V131L250 169L80 132Z" fill="#abcfff"/>
    <path d="M73 121L174 71L330 121L240 171Z" fill="url(#ground)" stroke="white" stroke-width="2"/>
    <path d="M105 116L174 81L306 120L220 160Z" stroke="#fff" stroke-width="2"/>
    <use href="#power-fan" transform="translate(260 69) scale(.55)" opacity=".7"/>
    <use href="#power-fan" transform="translate(143 65) scale(.62)" opacity=".8"/>
    <use href="#power-fan" transform="translate(198 50) scale(.94)"/>
    <use href="#battery" transform="translate(226 89) scale(.75)"/>
    <use href="#battery" transform="translate(251 98) scale(.75)"/>
    <use href="#array" transform="translate(148 93) scale(.77)"/>
    <use href="#array" transform="translate(113 107) scale(.78)"/>
    <use href="#array" transform="translate(180 119) scale(.7)"/>
    <g stroke="#79d8ff" stroke-width="1.5">
      <path d="M116 111L88 102V65L192 29L296 63V103L282 111" stroke-dasharray="3 5"/>
      <circle cx="88" cy="65" r="5" fill="#4299ff" stroke="white"/>
      <circle cx="296" cy="63" r="5" fill="#4d89fc" stroke="white"/>
    </g>
    <circle cx="308" cy="91" r="28" fill="url(#pulse)"/>
    <g fill="#2789f9"><circle cx="51" cy="132" r="3"/><circle cx="368" cy="130" r="3"/><circle cx="88" cy="99" r="2.5"/></g>
    <g stroke="#26cdb7" stroke-width="5" stroke-linecap="round"><path d="M108 115v-7m-6 9v-5M297 123v-7m5 5v-3"/></g>
  </svg>
</template>
