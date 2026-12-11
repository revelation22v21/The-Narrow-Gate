// Daily classic KJV verse. Rotates by local calendar day (day-of-year modulo the list).
// The HTML carries a static fallback; this script replaces the date, text, and reference.
(function () {
  "use strict";
  var dateEl = document.getElementById("dailyDate");
  var textEl = document.getElementById("dailyText");
  var citeEl = document.getElementById("dailyCite");
  var refEl = document.getElementById("dailyRef");
  if (!dateEl || !textEl || !citeEl || !refEl) return;

  var MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  // Exact 1769 King James Version wording.
  var VERSES = [
    ["Proverbs 3:5-6", "Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths."],
    ["John 1:5", "And the light shineth in darkness; and the darkness comprehended it not."],
    ["John 3:16", "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life."],
    ["John 14:6", "Jesus saith unto him, I am the way, the truth, and the life: no man cometh unto the Father, but by me."],
    ["Psalm 23:1", "The LORD is my shepherd; I shall not want."],
    ["Psalm 46:1", "God is our refuge and strength, a very present help in trouble."],
    ["Psalm 119:105", "Thy word is a lamp unto my feet, and a light unto my path."],
    ["Romans 1:16", "For I am not ashamed of the gospel of Christ: for it is the power of God unto salvation to every one that believeth; to the Jew first, and also to the Greek."],
    ["Romans 5:8", "But God commendeth his love toward us, in that, while we were yet sinners, Christ died for us."],
    ["Romans 8:28", "And we know that all things work together for good to them that love God, to them who are the called according to his purpose."],
    ["Ephesians 2:8-9", "For by grace are ye saved through faith; and that not of yourselves: it is the gift of God: Not of works, lest any man should boast."],
    ["Isaiah 40:31", "But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint."],
    ["Joshua 1:9", "Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest."],
    ["Matthew 6:33", "But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you."],
    ["2 Timothy 3:16", "All scripture is given by inspiration of God, and is profitable for doctrine, for reproof, for correction, for instruction in righteousness:"],
    ["Philippians 4:13", "I can do all things through Christ which strengtheneth me."],
    ["Psalm 119:11", "Thy word have I hid in mine heart, that I might not sin against thee."],
    ["Matthew 11:28", "Come unto me, all ye that labour and are heavy laden, and I will give you rest."],
    ["Isaiah 41:10", "Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee; yea, I will uphold thee with the right hand of my righteousness."],
    ["Jeremiah 29:11", "For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end."],
    ["Psalm 27:1", "The LORD is my light and my salvation; whom shall I fear? the LORD is the strength of my life; of whom shall I be afraid?"],
    ["1 John 1:9", "If we confess our sins, he is faithful and just to forgive us our sins, and to cleanse us from all unrighteousness."],
    ["Hebrews 11:1", "Now faith is the substance of things hoped for, the evidence of things not seen."],
    ["Micah 6:8", "He hath shewed thee, O man, what is good; and what doth the LORD require of thee, but to do justly, and to love mercy, and to walk humbly with thy God?"],
    ["John 8:32", "And ye shall know the truth, and the truth shall make you free."],
    ["Romans 12:2", "And be not conformed to this world: but be ye transformed by the renewing of your mind, that ye may prove what is that good, and acceptable, and perfect, will of God."],
    ["2 Corinthians 5:17", "Therefore if any man be in Christ, he is a new creature: old things are passed away; behold, all things are become new."],
    ["Hebrews 13:8", "Jesus Christ the same yesterday, and to day, and for ever."],
    ["James 1:5", "If any of you lack wisdom, let him ask of God, that giveth to all men liberally, and upbraideth not; and it shall be given him."],
    ["1 Peter 5:7", "Casting all your care upon him; for he careth for you."],
    ["Psalm 34:8", "O taste and see that the LORD is good: blessed is the man that trusteth in him."],
    ["Isaiah 26:3", "Thou wilt keep him in perfect peace, whose mind is stayed on thee: because he trusteth in thee."],
    ["John 16:33", "These things I have spoken unto you, that in me ye might have peace. In the world ye shall have tribulation: but be of good cheer; I have overcome the world."],
    ["Acts 4:12", "Neither is there salvation in any other: for there is none other name under heaven given among men, whereby we must be saved."],
    ["Psalm 121:1-2", "I will lift up mine eyes unto the hills, from whence cometh my help. My help cometh from the LORD, which made heaven and earth."],
    ["Lamentations 3:22-23", "It is of the LORD\u2019s mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness."]
  ];

  function pad(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function dayOfYear(d) {
    var start = Date.UTC(d.getFullYear(), 0, 1);
    var today = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    return Math.floor((today - start) / 86400000) + 1;
  }

  function refUrl(ref) {
    var q = ref.replace(/\u2013/g, "-").replace(/ /g, "+").replace(/:/g, "%3A");
    return "https://www.biblegateway.com/passage/?search=" + q + "&version=KJV";
  }

  var now = new Date();
  var verse = VERSES[(dayOfYear(now) - 1) % VERSES.length];
  dateEl.setAttribute("datetime", now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()));
  dateEl.textContent = MONTHS[now.getMonth()] + " " + now.getDate() + ", " + now.getFullYear();
  textEl.textContent = verse[1];
  citeEl.textContent = verse[0];
  refEl.setAttribute("href", refUrl(verse[0]));
})();
