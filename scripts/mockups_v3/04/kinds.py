import re
ROUNDUP = re.compile(r'^(sab-contradictions-\d|\d+-\d+-of-101-islamic|101-shabir|sab-contradictions-1-492|ehrman-contradictions)')
BACKGROUND = re.compile(r'stenograph|documentation|language-of-jesus|variant-readings|writing-discussions|christ-uninterrupted|capital-punishment|anti-semitic|the-editor')
NUMWORDS = r'\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|second|fourth)\b'
RULES = [
 ('numbers', lambda t, l: re.search(r'\bhow (many|old|long|large)\b|\bcount\b|\d', t) or (re.search(r'\d', l) and not re.search(r'\b(when|time|hour|day|reign begin)\b', t))),
 ('time', lambda t, l: re.search(r'^when\b|\btime\b|\bhour\b|\bday\b|\bbefore\b|\bafter\b|\bfirst\b|\blast\b|\bbegin\b', t)),
 ('people', lambda t, l: re.search(r'^(who|whom)\b|\bfather\b|\bsons?\b|\bchildren\b|\bname\b|\bsucceeded\b|in whose', t)),
 ('places', lambda t, l: re.search(r'^where\b|mountain or a plain|\bhome of\b|inside or outside|\bstand\b', t)),
 ('wording', lambda t, l: re.search(r'what did .* (say|call|give)|\bsign\b|\bsay\b|\brespond\b|\blists?\b|\bvoice\b|\bwrote\b|\bwrite\b|\brecipe\b|\bworshipped\b|\bstick\b', t)),
 ('morality', lambda t, l: re.search(r'^(is|are|does|do|can|should|may|will|has|if)\b|\bgod\b|\bok\b|\bsin\b|\bpunish|\bfree will\b|\bjudge|\bsaved\b|\btreated\b|\btempt|\blie\b|\boaths?\b|\bjust\b|\bmeek\b|\bgood\b', t)),
]
KINDS = {
 'numbers': 'Numbers', 'time': 'Time and order', 'people': 'Names and people', 'places': 'Places',
 'wording': 'Wording', 'morality': 'Morality and teaching', 'events': 'What happened',
 'roundup': 'Series roundups', 'background': 'Background essays'}
def kind(a):
    s = a['slug']; t = a['title'].lower(); l = ' '.join(x['l'] for x in (a['sides'] or [])).lower()
    if ROUNDUP.search(s): return 'roundup'
    if BACKGROUND.search(s): return 'background'
    for k, f in RULES:
        if f(t, l): return k
    return 'events'
