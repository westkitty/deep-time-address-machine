/**
 * Strictly sourced International Commission on Stratigraphy (ICS) geological
 * period boundaries (Ma), official ICS-inspired colors, global climate regimes,
 * and globally documented period organisms. No site-specific local fossils are
 * claimed or invented.
 */

export interface GeologicalPeriod {
  id: string;
  name: string;
  startMa: number; // older boundary
  endMa: number;   // younger boundary
  color: string;
  regime: 'Greenhouse' | 'Icehouse' | 'Transitional';
  worldSummary: string;
  organisms: string[];
}

export const GEOLOGICAL_PERIODS: GeologicalPeriod[] = [
  {
    id: 'cambrian',
    name: 'Cambrian',
    startMa: 541,
    endMa: 485.4,
    color: '#7FA056',
    regime: 'Greenhouse',
    worldSummary: 'Warm greenhouse seas with high sea levels and barren, uncolonized continents following the breakup of Pannotia.',
    organisms: [
      'Trilobites & early marine arthropods',
      'Anomalocaridid apex predators (radiodonts)',
      'Archaeocyathid reef sponges & brachiopods',
      'Early chordates (e.g., Pikaia, Haikouichthys)',
    ],
  },
  {
    id: 'ordovician',
    name: 'Ordovician',
    startMa: 485.4,
    endMa: 443.8,
    color: '#009270',
    regime: 'Transitional',
    worldSummary: 'Extensive epicontinental seas hosting the Great Ordovician Biodiversification Event, ending in a sharp Late Ordovician glaciation.',
    organisms: [
      'Orthoconic nautiloid cephalopods',
      'Graptolites & crinoid sea-lily meadows',
      'Tabulate & rugose coral-bryozoan reefs',
      'Earliest non-vascular land plants (bryophyte spores)',
    ],
  },
  {
    id: 'silurian',
    name: 'Silurian',
    startMa: 443.8,
    endMa: 419.2,
    color: '#B3E1B6',
    regime: 'Greenhouse',
    worldSummary: 'Stabilized warm climate and rising seas; vascular plants and early arthropods begin establishing terrestrial ecosystems.',
    organisms: [
      'Eurypterids (sea scorpions)',
      'Early jawed fishes (acanthodians) & jawless ostracoderms',
      'Cooksonia & earliest vascular land plants',
      'Stromatoporoid–coral reef builders',
    ],
  },
  {
    id: 'devonian',
    name: 'Devonian',
    startMa: 419.2,
    endMa: 358.9,
    color: '#CB8C37',
    regime: 'Greenhouse',
    worldSummary: 'Warm "Age of Fishes" with vast tropical carbonate reefs, the first rooted tree forests, and the water-to-land transition of vertebrates.',
    organisms: [
      'Armored placoderm fishes & lobe-finned fishes',
      'Early tetrapods (e.g., Tiktaalik, Acanthostega)',
      'Archaeopteris progymnosperm tree forests',
      'Ammonoid cephalopods & massive stromatoporoid reefs',
    ],
  },
  {
    id: 'carboniferous',
    name: 'Carboniferous',
    startMa: 358.9,
    endMa: 298.9,
    color: '#67A599',
    regime: 'Icehouse',
    worldSummary: 'High atmospheric oxygen, sprawling equatorial coal swamps, and major Gondwanan ice sheets as continents converge toward Pangaea.',
    organisms: [
      'Giant lycopsid scale trees (Lepidodendron) & horsetails',
      'Giant terrestrial arthropods (Arthropleura, Meganeura)',
      'Early amniotes & diverse temnospondyl amphibians',
      'Crinoid-rich seas & diverse cartilaginous fishes',
    ],
  },
  {
    id: 'permian',
    name: 'Permian',
    startMa: 298.9,
    endMa: 251.9,
    color: '#F04028',
    regime: 'Transitional',
    worldSummary: 'Pangaea fully assembled into a single supercontinent with vast arid continental interiors, ending in the Siberian Traps mass extinction.',
    organisms: [
      'Synapsids: pelycosaurs (Dimetrodon) & therapsids',
      'Glossopteris seed-fern floras across Gondwana',
      'Early conifers & ginkgophytes',
      'Fusulinid foraminifera & late Paleozoic trilobites',
    ],
  },
  {
    id: 'triassic',
    name: 'Triassic',
    startMa: 251.9,
    endMa: 201.4,
    color: '#812B92',
    regime: 'Greenhouse',
    worldSummary: 'Hot, strongly monsoonal Pangaea recovering from the end-Permian extinction; rifting begins to fracture the supercontinent late in the period.',
    organisms: [
      'Early dinosaurs & diverse pseudosuchian archosaurs',
      'First true mammals & cynodonts',
      'Marine ichthyosaurs, nothosaurs & ceratitic ammonoids',
      'Modern-style scleractinian corals & cycad-conifer floras',
    ],
  },
  {
    id: 'jurassic',
    name: 'Jurassic',
    startMa: 201.4,
    endMa: 145.0,
    color: '#34B2C9',
    regime: 'Greenhouse',
    worldSummary: 'Pangaea splits into Laurasia and Gondwana, opening the Central Atlantic; warm, humid greenhouse climate with no polar ice caps.',
    organisms: [
      'Sauropod & theropod dinosaurs (e.g., Allosaurus, Stegosaurus)',
      'Pterosaurs & early feathered avialans (Archaeopteryx)',
      'Plesiosaurs, ichthyosaurs & abundant ammonites',
      'Lush conifer, bennettitalean, fern & ginkgo forests',
    ],
  },
  {
    id: 'cretaceous',
    name: 'Cretaceous',
    startMa: 145.0,
    endMa: 66.0,
    color: '#7FC64E',
    regime: 'Greenhouse',
    worldSummary: 'Peak Mesozoic greenhouse and high sea levels flooding continental interiors; flowering plants radiate before the Chicxulub impact at 66 Ma.',
    organisms: [
      'Radiating flowering plants (angiosperms) & pollinating insects',
      'Hadrosaurs, ceratopsians, titanosaurs & tyrannosaurs',
      'Mosasaurs, rudist reef bivalves & coccolithophore chalk seas',
      'Early placental and marsupial mammal lineages',
    ],
  },
  {
    id: 'paleogene',
    name: 'Paleogene',
    startMa: 66.0,
    endMa: 23.03,
    color: '#FD9A52',
    regime: 'Transitional',
    worldSummary: 'Rapid mammalian radiation after 66 Ma; India collides with Eurasia (~50 Ma) raising the Himalayas, and Antarctica glaciates near 34 Ma.',
    organisms: [
      'Radiating placental mammals (early primates, whales, ungulates)',
      'Large flightless & modern crown-group birds',
      'Subtropical broadleaf forests expanding to high latitudes (Eocene)',
      'Nummulite foraminifera & modern teleost reef fishes',
    ],
  },
  {
    id: 'neogene',
    name: 'Neogene',
    startMa: 23.03,
    endMa: 2.58,
    color: '#FFE619',
    regime: 'Icehouse',
    worldSummary: 'Progressive global cooling, expansion of C4 grasslands, closing of the Isthmus of Panama, and emergence of early hominins in Africa.',
    organisms: [
      'Grazing mammals (horses, bovids, proboscideans)',
      'Expanding savanna & temperate grassland ecosystems',
      'Baleen whales, pinnipeds & giant sharks (Otodus megalodon)',
      'Early hominins (Sahelanthropus, Australopithecus)',
    ],
  },
  {
    id: 'quaternary',
    name: 'Quaternary',
    startMa: 2.58,
    endMa: 0,
    color: '#F9F97F',
    regime: 'Icehouse',
    worldSummary: 'Bipolar icehouse with repeated Pleistocene glacial–interglacial cycles shaping modern coastlines, lakes, and human civilization.',
    organisms: [
      'Pleistocene megafauna (mammoths, mastodons, ground sloths)',
      'Modern Homo sapiens & Holocene domestic ecosystems',
      'Boreal taiga, temperate deciduous & tropical rainforest biomes',
      'Modern scleractinian coral reefs & pelagic marine fauna',
    ],
  },
];

export function getPeriodForAge(ageMa: number): GeologicalPeriod {
  for (const p of GEOLOGICAL_PERIODS) {
    if (ageMa <= p.startMa && ageMa >= p.endMa) {
      return p;
    }
  }
  return ageMa > 540 ? GEOLOGICAL_PERIODS[0] : GEOLOGICAL_PERIODS[GEOLOGICAL_PERIODS.length - 1];
}

export function getClimateBand(absLat: number, regime: GeologicalPeriod['regime']): string {
  if (regime === 'Greenhouse') {
    if (absLat < 15) return 'Hot Equatorial / Tropical';
    if (absLat < 32) return 'Subtropical / Arid-Warm Belt';
    if (absLat < 58) return 'Warm Temperate (Ice-Free)';
    return 'Cool Polar Temperate (No Ice Cap)';
  }
  if (regime === 'Icehouse') {
    if (absLat < 12) return 'Humid Equatorial Tropics';
    if (absLat < 28) return 'Subtropical / Trade-Wind Belt';
    if (absLat < 52) return 'Temperate Mid-Latitudes';
    if (absLat < 66) return 'Subpolar / Boreal';
    return 'Polar / Glacial Zone';
  }
  // Transitional
  if (absLat < 14) return 'Equatorial / Tropical';
  if (absLat < 30) return 'Subtropical Belt';
  if (absLat < 55) return 'Temperate Mid-Latitudes';
  return 'Cool High-Latitude / Polar';
}
