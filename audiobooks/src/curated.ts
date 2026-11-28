import { parseDuration } from './api';

// Hand-picked LibriVox recordings (each checked for playable chapters on
// 2026-11-28). LibriVox only has public-domain books, so the newest are from
// about 1930. These lean toward the 1900s-1930 end of the catalogue.
export type Pick = {
  id: string;
  title: string;
  author: string;
  year?: number;
  runtime: number;
  /** Podcasts: 'serial' plays from episode 1; 'stories' lists newest first. */
  kind?: 'serial' | 'stories';
  cover?: string;
};
export type Shelf = { title: string; blurb: string; books: Pick[] };

const p = (id: string, title: string, author: string, year: number | undefined, runtime: string): Pick => ({
  id, title, author, year, runtime: parseDuration(runtime),
});

export const KIDS_SHELVES: Shelf[] = [
  {
    title: 'Bedtime and little ones',
    blurb: 'Short, gentle stories to wind down with',
    books: [
      p('velveteenduet_librivox', 'The Velveteen Rabbit', 'Margery Williams', 1922, '22:44'),
      p('winniethepooh_2201_librivox', 'Winnie-the-Pooh', 'A. A. Milne', 1926, '2:54:29'),
      p('houseatpoohcorner_2402_librivox', 'The House at Pooh Corner', 'A. A. Milne', 1928, '3:02:55'),
      p('thetaleofpeterrabbitandothers_2008_librivox', 'The Tale of Peter Rabbit and Others', 'Beatrix Potter', 1902, '2:57:33'),
      p('flittlepigrobinson_2601_librivox', 'The Tale of Little Pig Robinson', 'Beatrix Potter', 1930, '1:06:01'),
      p('raggedy_ann_librivox', 'Raggedy Ann Stories', 'Johnny Gruelle', 1918, '1:49:53'),
      p('old_mother_west_wind_law_librivox', 'Old Mother West Wind', 'Thornton W. Burgess', 1910, '1:38:58'),
      p('unclewiggilyinwonderland_version2_2010_librivox', 'Uncle Wiggily in Wonderland', 'Howard R. Garis', undefined, '3:01:26'),
      p('just_so_stories', 'Just So Stories', 'Rudyard Kipling', 1902, '3:33:01'),
    ],
  },
  {
    title: 'Mysteries and adventures',
    blurb: 'Detectives, inventors and talking animals',
    books: [
      p('towertreasurev5_2404_librivox', 'The Hardy Boys: The Tower Treasure', 'Franklin W. Dixon', 1927, '4:10:02'),
      p('secretoldclockver2_2602_librivox', 'Nancy Drew: The Secret of the Old Clock', 'Carolyn Keene', 1930, '3:29:33'),
      p('hiddenstaircase_2601_librivox', 'Nancy Drew: The Hidden Staircase', 'Carolyn Keene', 1930, '4:47:57'),
      p('mysterycabinisland_2501_librivox', 'The Hardy Boys: The Mystery of Cabin Island', 'Franklin W. Dixon', 1929, '4:13:33'),
      p('story_of_doctor_dolittle_librivox', 'The Story of Doctor Dolittle', 'Hugh Lofting', 1920, '3:08:46'),
      p('bobbsey_twins_deep_blue_sea_1902_librivox', 'The Bobbsey Twins on the Deep Blue Sea', 'Laura Lee Hope', 1918, '4:24:42'),
      p('tom_swift_diamond_makers_1309_librivox', 'Tom Swift Among the Diamond Makers', 'Victor Appleton', 1911, '4:31:36'),
      p('justwilliam_dw_librivox', 'Just William', 'Richmal Crompton', 1922, '5:58:41'),
    ],
  },
  {
    title: 'Big-kid classics',
    blurb: 'The ones worth knowing, read aloud',
    books: [
      p('peter_pan_0707_librivox', 'Peter Pan', 'J. M. Barrie', 1911, '5:04:09'),
      p('wizard_of_oz', 'The Wonderful Wizard of Oz', 'L. Frank Baum', 1900, '3:44:51'),
      p('wind_in_the_willows_collab_librivox', 'The Wind in the Willows', 'Kenneth Grahame', 1908, '6:29:43'),
      p('toadoftoadhall_2603_librivox', 'Toad of Toad Hall', 'A. A. Milne', 1929, '3:18:37'),
      p('bambialifeinthewoods_2402_librivox', 'Bambi: A Life in the Woods', 'Felix Salten', 1923, '4:52:42'),
      p('secret_garden_librivox', 'The Secret Garden', 'Frances Hodgson Burnett', 1911, '9:08:25'),
      p('anne_greengables_librivox', 'Anne of Green Gables', 'L. M. Montgomery', 1908, '8:37:32'),
      p('fivechildren_librivox', 'Five Children and It', 'E. Nesbit', 1902, '5:38:46'),
      p('ozma_of_oz_librivox', 'Ozma of Oz', 'L. Frank Baum', 1907, '4:06:57'),
      p('hitty_2607_librivox', 'Hitty, Her First Hundred Years', 'Rachel Field', 1929, '6:15:32'),
    ],
  },
];

export const NEWER: Pick[] = [
  p('greatgatsby_2101_librivox', 'The Great Gatsby', 'F. Scott Fitzgerald', 1925, '5:38:03'),
  p('themaltesefalconnovel_2603_librivox', 'The Maltese Falcon', 'Dashiell Hammett', 1930, '6:48:36'),
  p('sunalsorises_2202_librivox', 'The Sun Also Rises', 'Ernest Hemingway', 1926, '6:43:12'),
  p('redharvest_2502_librivox', 'Red Harvest', 'Dashiell Hammett', 1929, '6:24:18'),
  p('farewelltoarms_2501_librivox', 'A Farewell to Arms', 'Ernest Hemingway', 1929, '8:21:24'),
  p('mrsdalloway_2103_librivox', 'Mrs. Dalloway', 'Virginia Woolf', 1925, '7:53:51'),
  p('39_steps_0807_librivox', 'The Thirty-Nine Steps', 'John Buchan', 1915, '4:20:42'),
  p('tarzan_apes_mfs', 'Tarzan of the Apes', 'Edgar Rice Burroughs', 1912, '9:20:59'),
  p('princess_of_mars_librivox', 'A Princess of Mars', 'Edgar Rice Burroughs', 1912, '7:10:09'),
  p('siddhartha_ap_librivox', 'Siddhartha', 'Hermann Hesse', 1922, '5:06:16'),
  p('prophet1_1901_librivox', 'The Prophet', 'Kahlil Gibran', 1923, '1:29:09'),
  p('metamorphosis_librivox', 'The Metamorphosis', 'Franz Kafka', 1915, '2:34:25'),
  p('captain_blood_librivox', 'Captain Blood', 'Rafael Sabatini', 1922, '12:11:54'),
  p('hound_baskervilles_librivox', 'The Hound of the Baskervilles', 'Arthur Conan Doyle', 1902, '5:52:59'),
];



// ---- Free modern audio (2000s on) -------------------------------------------
// Podcast novels, audio dramas and story shows that their authors and publishers
// give away. Episodes come from each show's public feed via /api/earshot/show.
// Hand-picked so no pirated "free audiobook" feeds get in (checked 2026-11-28).
const pod = (itunes: string, title: string, author: string, year: number | undefined, kind: 'serial' | 'stories', cover: string): Pick => ({
  id: `pod-${itunes}`, title, author, year, runtime: 0, kind, cover,
});

export const MODERN_KIDS: Shelf = {
  title: "New kids’ stories",
  blurb: "Fresh stories for kids, new episodes every week",
  books: [
    pod('1246443751', "Circle Round", "WBUR", 2017, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/54/38/74/543874b1-821b-9e11-6f5d-965d2f0c5245/mza_218851255204087494.jpg/600x600bb.jpg'),
    pod('948976028', "Stories Podcast", "Starglow Media", 2015, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/c5/23/1b/c5231b96-7281-a1fc-3478-9ecbf7dac507/mza_982026163758493178.jpeg/600x600bb.jpg'),
    pod('719585944', "Story Pirates", "Story Pirates", 2013, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/06/40/0d/06400df3-052b-e503-1cd7-783cfe435d32/mza_2584487554373114557.jpg/600x600bb.jpg'),
    pod('1164278826', "What If World", "Eric O’Keeffe", 2016, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/97/1c/9b/971c9b5f-c6eb-4920-da00-ecbbb3607822/mza_7421501236766973613.jpg/600x600bb.jpg'),
    pod('94571049', "Storynory", "Storynory", 2005, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/8a/3d/1a/8a3d1a43-8400-b13b-e437-71602e56d593/mza_17946311674477735326.jpg/600x600bb.jpg'),
    pod('1039511252', "Little Stories for Tiny People", "Rhea Pechter", 2016, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/bd/09/9d/bd099dc4-9a2f-d7a6-d9df-e73f31653e98/mza_15181760892255234003.jpg/600x600bb.jpg'),
    pod('1483233279', "Greeking Out", "National Geographic Kids", 2019, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/ed/59/8d/ed598d66-4ed7-172f-6bd5-3143f01bdeda/mza_2990023010383729301.jpg/600x600bb.jpg'),
  ],
};

export const KIDS_SERIALS: Shelf = {
  title: "Kids’ audio adventures",
  blurb: "Mystery and space serials to binge in order",
  books: [
    pod('1158031787', "The Unexplainable Disappearance of Mars Patel", "GZM Shows", 2016, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/51/e7/eb/51e7ebc5-fafe-b8eb-e439-014fc53af6c4/mza_6287326359293890331.jpeg/600x600bb.jpg'),
    pod('1348470106', "Six Minutes", "GZM Shows", 2018, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/dc/86/87/dc86876b-75a5-3dcc-dfc7-93c00d5d73df/mza_11649606284826288390.jpeg/600x600bb.jpg'),
    pod('1139672164', "The Alien Adventures of Finn Caspian", "GZM Shows", 2016, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/8c/29/32/8c2932b9-058a-6ef0-ebd8-24f37d8d9bda/mza_12180891626166191596.jpeg/600x600bb.jpg'),
  ],
};

export const POD_NOVELS: Shelf = {
  title: "Podcast novels",
  blurb: "Whole novels, given away free by their authors",
  books: [
    pod('297409792', "The Infected Trilogy", "Scott Sigler", 2008, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts112/v4/c9/c0/f5/c9c0f5b8-52fc-32f7-eb20-8c192dd4337f/mza_10383753016845530183.jpg/600x600bb.jpg'),
    pod('1639578446', "Nocturnal", "Scott Sigler", 2012, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts122/v4/c4/bb/9e/c4bb9edc-b051-6524-a486-152f17a49722/mza_6840300140111772016.jpeg/600x600bb.jpg'),
    pod('1843723558', "Ancestor", "Scott Sigler", 2010, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/f5/ab/92/f5ab9260-b95e-4299-80bd-5097f64190cd/mza_4230942261190913703.jpg/600x600bb.jpg'),
    pod('955037171', "The Galactic Football League", "Scott Sigler", 2009, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/fe/c3/8d/fec38d89-9c08-887c-a042-5d030572dc55/mza_459684648793514688.jpeg/600x600bb.jpg'),
    pod('1739642851', "Trader’s Tales (Quarter Share and sequels)", "Nathan Lowell", 2007, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/ee/64/40/ee644006-27b4-6d6e-3d7b-adb15709e2a5/mza_6454775303046166921.jpg/600x600bb.jpg'),
    pod('306973546', "Down and Out in the Magic Kingdom", "Cory Doctorow", 2003, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts62/v4/13/fe/89/13fe8969-49fa-1889-b20d-1ccdf10a210e/mza_4315101882708462039.jpg/600x600bb.jpg'),
    pod('129554871', "7th Son: Descent", "J.C. Hutchins", 2006, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts126/v4/a6/83/1b/a6831b07-a6f9-60dc-b97b-caaf1ba4fbf9/mza_2992098700407421883.jpg/600x600bb.jpg'),
    pod('202915641', "7th Son: Deceit", "J.C. Hutchins", 2007, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts71/v4/3b/21/3c/3b213c46-b3f1-e5f8-4e5c-02741b2a83b6/mza_5395678876799711644.jpg/600x600bb.jpg'),
    pod('562794578', "7th Son: Destruction", "J.C. Hutchins", 2008, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts71/v4/aa/35/62/aa356265-6a62-19a1-57a0-8eb04696909c/mza_625102947327712326.jpg/600x600bb.jpg'),
    pod('317035619', "Playing for Keeps", "Mur Lafferty", 2007, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts62/v4/37/e4/1f/37e41fe2-316c-8751-35be-ca8224a03490/mza_8773389587721456533.jpg/600x600bb.jpg'),
    pod('373916145', "The Prince of Hazel & Oak", "John Lenahan", 2010, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/35/66/fc/3566fce5-56dd-c23e-c43b-45db80ab4958/mza_2084980750129788941.jpg/600x600bb.jpg'),
    pod('563111787', "MOREVI: The Chronicles of Rafe and Askana", "Tee Morris and Lisa Lee", 2005, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts71/v4/5b/a8/bf/5ba8bf4d-bbc3-3adb-4a80-5a0a6916723d/mza_4613981446892000485.jpg/600x600bb.jpg'),
  ],
};

export const DRAMAS: Shelf = {
  title: "Audio dramas",
  blurb: "Full-cast stories told in episodes; start at episode 1",
  books: [
    pod('313300476', "We’re Alive", "Wayland Productions", 2009, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/88/38/f3/8838f306-076f-a82c-e438-d15ed81ad212/mza_4177118826207111524.jpeg/600x600bb.jpg'),
    pod('909552816', "Wolf 359", "Kinda Evil Genius", 2014, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts5/v4/d6/af/60/d6af60d2-cf8d-7cfe-1499-2dae208d535f/mza_187903058843893414.jpg/600x600bb.jpg'),
    pod('536258179', "Welcome to Night Vale", "Night Vale Presents", 2012, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/be/28/8d/be288d7f-b604-8fa0-4da6-ad7c331d1680/mza_9522644403683950291.jpg/600x600bb.jpg'),
    pod('1024247322', "Limetown", "Two-Up", 2015, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/d2/2e/52/d22e5203-0e33-ec5b-b490-da85734784e5/mza_17216057226925912729.jpeg/600x600bb.jpg'),
    pod('1053268058', "The Bright Sessions", "Atypical Artists", 2015, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/9b/78/fd/9b78fde1-8cef-fa28-a3cb-d59ca8dfdf70/mza_13093622352184435616.jpeg/600x600bb.jpg'),
    pod('1098194172', "Archive 81", "Dead Signals", 2016, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts115/v4/03/83/2c/03832cea-76dd-737f-6c47-6242a4fab6be/mza_10137329650737293243.jpg/600x600bb.jpg'),
    pod('1095138637', "The Magnus Archives", "Rusty Quill", 2016, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts115/v4/01/2b/f6/012bf6cf-da73-11a8-4666-d65ad58dcea5/mza_1748774726906212092.jpg/600x600bb.jpg'),
    pod('1485435369', "Old Gods of Appalachia", "DeepNerd Media", 2019, 'serial', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/aa/c8/c6/aac8c647-6073-0a38-cb68-47298fc73ab7/mza_990133593394875927.jpeg/600x600bb.jpg'),
    pod('502304410', "The Truth", "The Truth", 2012, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/a8/57/5b/a8575bf5-bc35-e755-4a3a-a399dfb1cfc1/mza_14694483306936680780.jpg/600x600bb.jpg'),
  ],
};

export const SHORTS: Shelf = {
  title: "Short stories, read aloud",
  blurb: "New fiction from today’s writers, one story an episode",
  books: [
    pod('1244649384', "LeVar Burton Reads", "LeVar Burton", 2017, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts126/v4/5b/a9/12/5ba9124a-eb6d-6fcc-bd8e-75de88b73517/mza_5106699898373276155.jpg/600x600bb.jpg'),
    pod('256945396', "The New Yorker: Fiction", "The New Yorker", 2007, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/06/5d/f2/065df280-c91f-b43c-2396-51affc5dc883/mza_15681886892269349970.jpeg/600x600bb.jpg'),
    pod('253191824', "Selected Shorts", "Symphony Space", undefined, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts126/v4/89/b3/69/89b369f4-f554-5e4e-d47e-5b43fd7811e3/mza_6309785094485113893.jpg/600x600bb.jpg'),
    pod('73329293', "Escape Pod", "Escape Artists", 2005, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts115/v4/04/0b/7a/040b7a5c-9d5e-adeb-79e2-a2c3db87d22d/mza_10472121198009274565.jpg/600x600bb.jpg'),
    pod('276266378', "PodCastle", "Escape Artists", 2008, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/4c/29/02/4c290275-90b7-066d-594b-ac58109e1589/mza_10266892574731163987.jpg/600x600bb.jpg'),
    pod('179911785', "PseudoPod", "Escape Artists", 2006, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts122/v4/30/c3/ff/30c3ff88-de24-6039-8ed7-e268546f8c4b/mza_13084250474436464818.jpg/600x600bb.jpg'),
    pod('451249755', "Cast of Wonders", "Escape Artists", 2012, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts112/v4/db/54/be/db54be55-82b7-29c1-6a89-a9da8649673d/mza_17552934384383105766.jpg/600x600bb.jpg'),
    pod('288472896', "Clarkesworld Magazine", "Clarkesworld", 2008, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts123/v4/03/92/15/039215a8-0505-0ad2-729a-c0ef196a5ae7/mza_2363029091656906209.jpg/600x600bb.jpg'),
    pod('375802058', "Lightspeed Magazine", "Adamant Press", 2010, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/46/b9/f9/46b9f973-0eb9-3ded-4078-37dc08d1cc61/mza_15284140974210240263.jpeg/600x600bb.jpg'),
    pod('1686201653', "The Drabblecast", "Norm Sherman", 2008, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/1d/83/b7/1d83b748-1167-77c2-b3e5-34fcbf58bee2/mza_11304327242584549519.jpg/600x600bb.jpg'),
    pod('81294582', "Cory Doctorow’s podcast", "Cory Doctorow", 2005, 'stories', 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts125/v4/ba/15/8a/ba158af0-9088-cc3e-663a-ca2da8c6aa80/mza_4445326991353148012.png/600x600bb.jpg'),
  ],
};
export const MODERN_SHELVES = [POD_NOVELS, DRAMAS, SHORTS];
export const KIDS_PAGE = [MODERN_KIDS, KIDS_SERIALS, ...KIDS_SHELVES];

const mix = (shelves: Shelf[], n: number) =>
  Array.from({ length: n }, (_, i) => shelves.map((s) => s.books[i])).flat().filter(Boolean);
/** A taste of each kids' shelf for the Home page, newest first. */
export const KIDS_SAMPLER: Pick[] = mix([MODERN_KIDS, KIDS_SERIALS, ...KIDS_SHELVES], 3);
/** A taste of the free modern shelves for the Home page. */
export const MODERN_SAMPLER: Pick[] = mix(MODERN_SHELVES, 4);

export const PICKS: Record<string, Pick> = Object.fromEntries(
  [...KIDS_PAGE, ...MODERN_SHELVES].flatMap((s) => s.books).concat(NEWER).map((b) => [b.id, b]),
);
