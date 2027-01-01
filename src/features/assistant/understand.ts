import { normalise } from "./language";

/*
 * Works out what a visitor is asking.
 *
 * 1. `conceptsIn` finds the ideas in a message (fee, certificate, Lahore, "after a date"…) in
 *    English, Roman Urdu and Urdu, allowing for small spelling mistakes.
 * 2. `RULES` turn a combination of ideas into one precise question. A rule also says which
 *    ideas it has dealt with, so "certificate after completing the course" is only about the
 *    certificate, while "the fee and the certificate" is about both.
 * 3. `understand` reads the message together with the visitor's earlier ones, so "And in
 *    Lahore?" or "Can I join after that?" is understood in context.
 *
 * Each question has its own approved answer in knowledge/aida/17–19 (Admin → Knowledge base).
 */

const rx = (latin: string, urdu?: string) => new RegExp(`\\b(?:${latin})\\b${urdu ? `|${urdu}` : ""}`);

const MONTH = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const URDU_MONTHS = ["جنوری", "فروری", "مارچ", "اپریل", "مئی", "جون", "جولائی", "اگست", "ستمبر", "اکتوبر", "نومبر", "دسمبر"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const CONCEPTS = {
  // The programme in general
  COURSE: rx("courses?|programs?|programmes?|training|class(?:es)?|batch(?:es)?", "کورس|پروگرام|کلاس|ٹریننگ"),
  INFO: rx("info|information|details?|tell me about|about (?:the |this |your )?(?:course|programme|program)|which courses?|what courses?|how many courses|kitne courses|kaun ?se courses?|(?:courses?|programmes?) (?:do|does) (?:you|aida)|(?:course|programme?) (?:kya|kia) hai|what (?:is|s) (?:this|the|your) (?:course|programme?)|maloomat", "معلومات|تفصیل"),
  ABOUT: rx("what is aida|what s aida|about aida|aida (?:kya|kia)|what does aida|aida stands? for|aida ka matlab|full form|what (?:do|does) (?:you|it|aida) offer|about (?:the |your )?academy|academy (?:is )?(?:all )?about", "AIDA کیا|aida کیا|تعارف"),
  LEARN: rx("(?:which|what|kaun ?se) (?:ai )?tools|learn|(?<!machine |deep |e )learning|syllabus|curriculum|topics?|subjects|outline|modules?|teach|taught|covered?|se+kh\\w*|si+kh\\w*|parha(?:ya|yenge|te|ti)?", "نصاب|سیکھ|پڑھا"),
  SKILLS: rx("skills?|hunar|gain|able to (?:do|build|make|create)|what can i (?:do|build|make|create)", "مہارت|ہنر"),
  BENEFIT: rx("what will i get|is (?:this|it) (?:course )?(?:for|good for|right for) me|for my (?:startup|business|shop|company)|(?:course|programme|this|it|that) (?:\\w+ )?help|help me (?:in|with|to)|benefits?|advantages?|outcomes?|worth it|why should|why join|use of|useful|fa[iy]d[ae]h?|fa[iy]e?de|fawaid|kya milega", "فائدہ|فائدے|فوائد"),
  AGENT: rx("(?:ai )?employees?|ai agents?|agents?|ai assistants?|chat ?bots?|whatsapp (?:ai|bot|assistants?)|virtual assistant", "ایجنٹ|ایمپلائی|اسسٹنٹ|ملازم بنا"),
  WEBSITE: rx("(?:build|make|create|develop|learn|publish|design|bana\\w*) .{0,20}web ?sites?|web ?sites? .{0,20}(?:bana\\w*|build|develop\\w*|making|design)|web development", "ویب سائٹ بنا"),
  AUTOMATION: rx("automations?|automate|workflows?", "آٹومیشن"),
  TECH: rx("rag|mcp|apis?|embeddings?|vectors?|integrations?|llms?|prompt(?:ing|s)?", "ایمبیڈنگ"),
  BUILD: rx("build|make|create|develop|bana\\w*", "بنا"),
  BEGINNER: rx("who can (?:join|enrol+|apply|take|do)|eligib\\w*|qualifications?|too (?:basic|easy|hard|difficult|advanced)|already know|(?:is|be) (?:it|this|the course) (?:very |too |so )?(?:hard|difficult|easy|tough)|mushkil|a+sa+n|housewi\\w+|(?:able to|can i) (?:follow|understand|keep up)|coding|programming|coders?|beginners?|experience|background|non technical|not (?:very |at all )?technical|zero knowledge|never (?:written|done|used|coded|programmed|touched|studied)|(?:don t|do not|can t|cannot) (?:know (?:how to )?)?(?:code|program)|from scratch|new to (?:ai|this)|basic knowledge|intermediate|advanced|tajurba|tajruba", "کوڈنگ|تجربہ|ابتدائی"),
  CLAUDE3: rx("(?:three|3|teen|which|names?(?: of)?|all) .{0,25}(?:claude|preparation) .{0,15}(?:courses?|programmes?|certifications?)|claude (?:preparation |prep )?courses?|preparation courses?|(?:three|teen) courses|claude (?:code )?101|cowork|co work", "کلاڈ کورس|تین کورس|تیاری کورس|Claude کورس|claude کورس|claude تیاری|تین claude"),
  CLAUDEPRO: rx("claude pro|pro (?:plan|subscription|version)|paid (?:claude|tools?|software|plan|subscription|version|account)|subscriptions?|chat ?gpt plus|(?:buy|purchase|khareed\\w*) .{0,15}claude", "سبسکرپشن|کلاڈ پرو"),
  CERTIFICATE: rx("certificates?|certifications?|certified|sertificate|certificat|sanad|degree|diploma", "سرٹیفکیٹ|سرٹیفیکیٹ|سند"),
  LIFETIME: rx("life ?time", "لائف ٹائم|تاحیات"),
  MATERIALS: rx("download\\w*|materials?|notes|lessons|course content|resources|recorded content|access", "مواد|نوٹس|اسباق|رسائی"),
  PROJECTFILES: rx("source code|project files?|keep (?:my|the) (?:projects?|files?|work|code)", "سورس کوڈ|پراجیکٹ فائل|پروجیکٹ فائل"),
  AFTERCOURSE: rx("after (?:the |this |my |your )?(?:course|programme|program|training|completing|completion|complete|finishing|graduat\\w*)(?: (?:the |this )?(?:course|programme|program))?|(?:once|when) i (?:finish|complete)|when (?:the |this )?(?:course|programme|program) (?:ends|is over)|(?:course|programme|program|training) (?:(?:complete|khatam|mukammal|finish) (?:hone|karne) )?ke baad|(?:khatam|mukammal|complete) (?:hone|karne) ke baad", "کورس کے بعد|پروگرام کے بعد|ہونے کے بعد|کرنے کے بعد"),
  SUPPORT: rx("whatsapp groups?|student groups?|groups?|community|seniors?|alumni|(?:previous|old|former|past) students|mashwar[ae]h?|mashura|consult\\w*|guidance|re?hnuma\\w*|assist(?:ance)?(?: me)?|support|help after|help me after", "رہنمائی|مشورہ|سینئر|گروپ|مدد"),
  // Money
  FEE: rx("fees?|fess|fes|costs?|price|pricing|prices|charges?|how much(?! time)(?: is| does| do| will)?|kitne (?:paise|pese|paisay)|kitni (?:fee|fees|raqam)|kharcha|expensive|mehn?ga|rupees|pkr|sar|usd|dollars?|riyals?", "فیس|قیمت|کتنے پیسے|خرچ"),
  INCLUDED: rx("includ\\w*|what do i get|kya kya milega|shamil", "شامل"),
  DISCOUNT: rx("relaxation|(?:don t|do not|dont) have (?:much |enough |any |the )?money|(?:too|very|bohat|bahut) (?:expensive|costly|mehn?ga)|(?:kam|kum) (?:kar|kr|ho sak)\\w*|(?:fees?|price) (?:bohat |bahut )?zyada|discounts?|\\d+ (?:off|percent off|feesad (?:kam|off))|promised (?:me )?(?:a )?(?:\\d+|half|free)|match (?:it|that|the|their|this)(?: (?:price|fees?|offer))?|competitors?|cheaper|sast[aie]|for free|(?:free|muft) (?:course|admission|class(?:es)?|mein)|muft|concessions?|scholarships?|fee waiver|waive|riayat|re?ayat|reduce .{0,15}fees?|(?:less|lower|cheaper|kam) .{0,12}(?:fees?|price)|fees? .{0,12}(?:kam|less|reduce)|special offer|offers|referral|refer (?:a )?friends?|bring .{0,25}(?:students?|friends?|people)|can t afford|cannot afford|can not afford", "رعایت|ڈسکاؤنٹ|فیس.{0,10}کم|اسکالرشپ"),
  INSTALMENT: rx("(?:2|3|do|teen|two|three) (?:dafa|dafah|baar|times)|\\d{4,} (?:now|abhi|today|pehle)|now and .{0,20}(?:later|next month|rest)|(?:rest|remaining|baqi|baki) .{0,15}(?:later|baad)|insta?l+ments?|instal?ments?|qist\\w*|kist\\w*|aqsat|(?:two|2|three|3|do|teen|half|small) (?:parts?|payments?|hisson|hisse)|pay (?:in )?half|half (?:fee|fees|payment|now)|(?:fees?|paise|payment) .{0,15}(?:later|baad mein|next (?:month|week)|agl[ea] (?:mahin\\w*|haft\\w*))|pay .{0,25}(?:next (?:month|week)|after i|when i)|salary .{0,12}(?:par|pe|ke baad|aane|milne)|after .{0,12}salary|partial(?:ly)?(?: payment)?|part payment|pay .{0,15}(?:monthly|later)|emi", "قسط|اقساط|آدھی فیس|(?:فیس|پیسے|ادائیگی).{0,20}(?:بعد میں|اگلے (?:مہینے|ماہ|ہفتے))"),
  PAYHOW: rx("pay (?:after|before|when|once|first|in advance|every|each)|(?:is the |one time )?payment (?:is )?(?:one time|monthly|once)|one time (?:payment|fee)|(?:how|where|kaise|kese|kahan|which) .{0,25}(?:pay|payment|transfer|send (?:the )?(?:fee|money)|jama)(?: .*)?|(?:pay|payment|fee|fees|paise) .{0,20}(?:kaise|kese|kahan|methods?|details|options?)|payment methods?|account (?:number|details)|bank (?:account|transfer|details)|easy ?paisa|jazz ?cash|iban|credit card", "ادائیگی کیسے|فیس کیسے|پیسے کیسے|ادائیگی|ایزی پیسہ|اکاؤنٹ نمبر"),
  REFUND: rx("refunds?|refundable|refunded|money ?back|fee back|get back|my money|money returned|wapas\\w*|wapis\\w*|wapsi|cancel\\w*|dissatisfied|not satisfied|change(?:d)? my mind|mutmain na\\w*|pasand na\\w*|deduct\\w*|penalty|katauti", "ریفنڈ|واپس|منسوخ|کٹوتی|مطمئن نہ"),
  // Requirements
  // "I don't know much about computers": about the person's skill, not about owning one.
  NOVICE: rx("(?:don t|do not|didn t|never|hardly|barely|not) (?:really |even |ever )?(?:know (?:much |a lot |anything |very much |how to (?:use|operate|work|run) )?|understand |learn(?:ed|t)? |used? |operated? |touched )(?:much |a lot )?(?:about |of |with |on )?(?:an? |the |any )?computers?(?! (?:i|is|to|should|will|would|do))|(?:not|bad|weak|poor|terrible|hopeless|slow|new|uncomfortable|nervous|scared|afraid) (?:\\w+ )?(?:good |comfortable |familiar |confident |great |expert |used )?(?:with|at|in|to|on|of) (?:a |the |using )?computers?|(?:no|little|basic|poor|weak|zero|limited) (?:computer|it) (?:skills?|knowledge|experience|literacy)|computer (?:skills?|knowledge) (?:is |are |\\w+ )?(?:weak|poor|basic|zero|low|bad)|computer illiterate|computers? (?:\\S+ ){0,4}(?:nahi|nahin|nai|kam|bohat kam) (?:\\w+ )?(?:pata|aa?t[aei]|ja+nt[aei]|samajh\\w*|seekha|chala\\w*|istemal)|computers? (?:\\S+ ){0,3}(?:kamzor|weak)(?: |$)", "کمپیوٹر(?: \\S+){0,4} (?:نہیں|کم) (?:\\S+ )?(?:آت|جانت|پتا|پتہ|معلوم|سمجھ|سیکھ|چلا)|کمپیوٹر(?: \\S+){0,3} کمزور"),
  LAPTOP: rx("laptops?|computer|pc|desktop|tablet|ipad|macbook|(?:using|use|on|with|from|by|via|only|sirf|kya|my) (?:a |my |the )?(?:mobile|phone|smart ?phone|cell)(?: phone)?|mobiles?(?: phone)?|smart ?phones?", "لیپ ٹاپ|کمپیوٹر|موبائل"),
  NEEDS: rx("what (?:else )?(?:do|will|would) i need|what (?:is|are|s) (?:needed|required|the requirements?)|requirements?|kya (?:kya )?(?:chahiye|zaroori)", "کیا (?:کیا )?(?:چاہیے|ضروری)"),
  REQUIRE: rx("compulsory|mandatory|must|lazmi|laazmi|requirements?|required|require|do i need|what .{0,12}need|need to have|zaroori|zaruri|chahiye|chahie|software|internet|conditions?|criteria", "ضروری|ضرورت|چاہیے|سافٹ ویئر|شرائط"),
  UNDER18: rx("under (?:18|eighteen|age)|below 18|younger than 18|minors?|(?:i am|i m|he is|she is|is|age) 1[0-7]|1[0-7] (?:years?|saal|yrs?)(?: old)?|my (?:son|daughter|child|children|kids?|younger (?:brother|sister))|(?:mera|meri) (?:beta|beti|bacha|bachi|chhota bhai)|18 saal se kam|parents? consent|guardian|teenagers?", "18 سال سے کم|بیٹا|بیٹی|بچے|والدین"),
  AGE: rx("age limit|too old|age|umar|umr|[3-7]\\d (?:years?|saal|yrs?)(?: old| ka| ki)?|retired|senior citizens?", "عمر"),
  // Joining
  JOIN: rx("(?:course|programme|class) (?:karna|krna|karni|lena|leni)|(?:want|like|wish) to (?:do|take|start) (?:the |this |your )?(?:course|programme|program|training|class(?:es)?)|join\\w*|enrol+\\w*|regist\\w*|admissions?|admitted|apply\\w*|applications?|sign up|take (?:the |this )?(?:course|class(?:es)?|admission)|class(?:es)? le sak\\w*|dakh?i?la|shamil hona|participate|start (?:the |this )?(?:course|class(?:es)?)|admission form", "داخلہ|رجسٹر|شامل ہو|درخواست|کلاس(?:یں|ز)? لے سک"),
  HOWJOIN: rx("(?:admission|join|apply|registration|register|enrol+\\w*|dakh?i?la) .{0,12}(?:kaise|kese)|(?:kaise|kese) .{0,12}(?:admission|join|apply|register|dakh?i?la)|how (?:do|can|to|should|would) .{0,10}(?:join|apply|register|enrol+|get admission)|get(?:ting)? started|(?:admission|registration|joining) (?:process|procedure|method|tareeqa|steps)", "داخل[ہے] (?:کیسے|کا طریقہ)|کیسے (?:داخلہ|شامل|رجسٹر)"),
  STUDY: rx("study|attend\\w*|learn|take class(?:es)?|parh\\w*", "پڑھ"),
  SEAT: rx("seats?|secure|reserve|confirm (?:my |the )?(?:place|seat|admission|spot|registration)|place confirm|admission (?:confirm|pakka)", "نشست|سیٹ"),
  INFOFIELDS: rx("(?:what|which|kya|kaun ?si) .{0,20}(?:information|info|details|documents?|papers|kaghaz|maloomat) .{0,30}(?:need\\w*|requir\\w*|give|provide|submit|bring|chahiye|deni|dein|from me)?|documents? (?:required|needed|chahiye)|form (?:mein|ask|asks|fields)", "کون سی معلومات|کیا معلومات|دستاویز|کاغذات"),
  ONGOING: rx("ongoing|already started|current batch|running batch|join (?:in between|now in)|started classes|chalte hue|chal rah[ai] (?:hai )?batch|late join\\w*|join late", "جاری بیچ"),
  // Classes
  CLASSLENGTH: rx("how long .{0,12}(?:each|one|a|every|per|single|the) (?:class|session|lecture)|(?:class|session|lecture) (?:length|duration)|how long (?:is|are|does|do) (?:class|classes|sessions?|lectures?)(?: last)?|(?:aik|ek|har) class kitn\\w*|class kitni (?:der|lambi)", "ایک کلاس کتن|کلاس کتنی (?:دیر|لمبی)"),
  DURATION: rx("(?:only|just|sirf|really) (?:one|1|aik|ek) (?:month|mahin\\w*)|month long|how long|duration|kitne (?:din|dino\\w*|haft\\w+|mahin\\w+|arse)|kitna (?:arsa|time|waqt)|mud+at|how many (?:days|weeks|months)|how much time|length of|kitn[aei] (?:lamb[aei]|ars[ae])", "مدت|دورانیہ|کتن[اےی] (?:دن|عرص|ہفت|مہین|ماہ|لمب)"),
  SCHEDULE: rx("schedules?|timings?|time ?table|class ?time|times?|waqt|hours?|days?|din|dino|dinon|kin dino|how many .{0,25}week|kitni classes|weekdays?|routine|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|peer|mangal|budh|jumm?erat|jumm?a", "اوقات|وقت|شیڈول|(?<!لائف )ٹائم|دن|پیر|منگل|بدھ|جمعرات|جمعہ"),
  CLOCK: rx("\\d{1,2}(?: \\d{2})? ?(?:am|pm)|\\d{1,2} (?:baje|bajay)", "\\d{1,2} بجے"),
  CHANGE: rx("chang(?:e|ed|ing)|switch(?:ed|ing)?|shift(?:ed)?|resched\\w*|move(?:d)?|instead|earlier|(?:subah|shaam|dopahar|din|baje) (?:mein |ko )?(?:ho|rakh) sak\\w*|(?:another|different|other|some other|earlier|later) (?:time|timing|slot)|badal\\w*|badl\\w*|tabdeel\\w*|(?:doosr[ae]|dusr[ae]|kisi aur) (?:time|waqt)", "بدل|تبدیل|(?:صبح|شام|دوپہر|دن|بجے) (?:میں |کو )?(?:ہو|رکھ) سک|(?:کسی اور|دوسر[اے]) وقت"),
  WHEN: rx("when|kab|kis waqt|kitne baje", "کب|کتنے بجے"),
  WHENSTART: rx("(?:next|new|agl[aei]|nay[ai]|upcoming) (?:batch|class(?:es)?|course|session)|batch (?:dates?|start\\w*|kab)|start(?:ing)? dates?|when .{0,30}(?:start|begin|commence)\\w*|kab (?:se )?(?:shuru|start)|(?:start|shuru) kab|when can i (?:join|start|enrol+)", "اگلا بیچ|نیا بیچ|کب شروع|شروع کب|بیچ کب"),
  EVENING: rx("evenings?|morning|afternoon|nights?|day ?time|shaam|sham|raat|subah|dopahar|after (?:work|office|duty|job|\\d{1,2} ?pm)|(?:office|duty|kaam|job) ke baad", "شام(?!ل)|صبح|دوپہر|رات کو"),
  WORKDAY: rx("i (?:work|have (?:a )?job|do (?:a )?job|am working|m working)|my (?:job|office|work|duty)|during the day|work(?:ing)? (?:hours|full time)|(?:meri|main) .{0,15}(?:job|naukri|office|duty)|job karta|job karti", "نوکری کرتا|کام کرتا|دفتر"),
  WEEKEND: rx("weekends?|saturdays?|sundays?|hafta itwar|itwar", "اتوار|ہفتہ اتوار|ویک اینڈ"),
  PRACTICE: rx("practice days?|preparation days?|thursday (?:to|till|until|se|and) sunday", "جمعرات سے اتوار"),
  GROUPAB: rx("groups? (?:a|b)(?: (?:and|or|aur|ya) (?:a|b))?", "گروپ (?:اے|بی|a|b)"),
  ONLINE: rx("on ?line|zoom|remote(?:ly)?|from home|ghar se|ghar baith\\w*|distance|virtual", "آن لائن|زوم|گھر سے"),
  PHYSICAL: rx("physical\\w*|class ?rooms?|in person|on ?site|face to face|off ?line|on campus|campus", "فزیکل|کلاس روم"),
  // A place of AIDA's own, as opposed to where the visitor is.
  BRANCH: rx("branch(?:es)?|campus(?:es)?|franchises?|(?:sub|regional|local) (?:office|centre|center)|(?:training )?cent(?:er|re)s?|(?:your|any|an|aida|ka|ki|koi) (?:\\w+ )?offices?|shaa?kh", "برانچ|شاخ|کیمپس|سینٹر|سنٹر|مرکز|(?:آپ کا|کوئی) دفتر"),
  LAHORE: rx("lahore", "لاہور"),
  ADDRESS: rx("(?:how (?:do|can) i|kaise) (?:reach|get to|find|pohanch\\w*)|directions?|visit|address|location|located|where (?:is|are|s) .{0,30}(?:academy|aida|class\\w*|campus|office|you|centre|center|institute)|(?:academy|class\\w*|office|campus|aida|centre|center) .{0,15}(?:kahan|kidhar)|kahan (?:hai|hain|par|pe)|google map", "پتہ|کہاں"),
  OTHERCITY: rx("karachi|islamabad|rawalpindi|pindi|multan|faisalabad|peshawar|quetta|sialkot|gujranwala|hyderabad|bahawalpur|sargodha|gujrat|sukkur|abbottabad|(?:another|other|different) city|(?:can t|cannot|not able to) (?:come|travel) to lahore|another way to (?:attend|join)|sahiwal|okara|kasur|sheikhupura|jhelum|mardan|swat|mirpur|muzaffarabad|gilgit|rahim yar khan|dera ghazi khan|larkana|(?:other than|besides|except|apart from|outside(?: of)?) lahore|lahore (?:ke|k|se) (?:ilawa|alawa|elawa|bahar)|(?:kisi )?(?:aur|doosr[ae]|dusr[ae]) (?:shehar|sheher|shahar|city)", "کراچی|اسلام آباد|راولپنڈی|پنڈی|ملتان|فیصل آباد|پشاور|کوئٹہ|سیالکوٹ|گوجرانوالہ|گجرات|حیدرآباد|سکھر|بہاولپور|سرگودھا|ایبٹ آباد|ساہیوال|اوکاڑہ|مردان|جہلم|لاہور (?:کے علاوہ|سے باہر)|(?:دوسرے|کسی اور|کسی) شہر"),
  ABROAD: rx("outside (?:of )?pakistan|abroad|overseas|foreign|saudi(?: arabia)?|ksa|riyadh|jeddah|dammam|makkah|madinah|uae|dubai|abu dhabi|sharjah|qatar|doha|kuwait|bahrain|oman|muscat|uk|england|london|usa|america|canada|australia|europe|germany|india|bangladesh|(?:other|another|different|any) countr(?:y|ies)|international\\w*|bahar (?:se|ke)|bairoon", "سعودی(?: عرب)?|ریاض|جدہ|دبئی|ابوظہبی|قطر|کویت|عمان|لندن|امریکہ|بیرون|دوسرے ملک|کسی اور ملک|پاکستان سے باہر"),
  ATTENDANCE: rx("attendance|haziri|hazri|(?:attend|join) (?:every|all|each)(?: \\w+){0,2} class(?:es)?|every class|all (?:the )?(?:live )?classes", "حاضری"),
  MISS: rx("miss(?:ed|ing|es)?|absent|skip|(?:can t|cannot|unable to|not able to|couldn t) attend|class(?:es)? (?:\\w+ )?(?:reh|chhoot|choot|chut|miss) \\w+|(?:fall|falling|fell|left) behind|peeche reh\\w*(?: \\w+)?|nahi (?:aa|le) sak\\w*|chutti", "چھوٹ|رہ جائ|رہ گئ|پیچھے رہ|غیر حاضر|چھٹی"),
  RECORDING: rx("record(?:ing|ings|ed)?|(?:watch|just|only) videos?|video lectures?", "ریکارڈ"),
  ONETOONE: rx("one (?:to|on) one|1 (?:to|on) 1|private (?:class\\w*|tuition|lessons?|training)|individual class\\w*|akele", "ون ٹو ون"),
  BATCHSIZE: rx("batch size|class size|how many (?:students|people)|kitne (?:students|log|bache)", "کتنے طلبہ|کتنے لوگ"),
  LANGUAGE: rx("(?:my|weak|poor|good|basic|speak|know|understand) english|english (?:is )?(?:weak|poor|not (?:very |so )?good|kamzor|nahi aati)|(?:which|what|kis|kaun ?si) (?:language|zaban|zuban)|medium of instruction|(?:taught|class(?:es)?|course|teach\\w*|lecture\\w*|parha\\w*) .{0,15}(?:in|mein) (?:urdu|english)|(?:urdu|english) (?:medium|mein (?:hogi|hoti|hota|parha\\w*))", "کس زبان|اردو میں پڑھا|انگریزی میں پڑھا"),
  // People and the academy
  JOB: rx("(?:get|find|give|provide|guarantee\\w*|milegi|a|any) .{0,12}jobs?|jobs? (?:mil\\w*|guarantee|placement|after|opportunit\\w*)|placements?|careers?|employment|freelanc\\w*|earn\\w*|income|make money|kama[ait]\\w*|naukri mil\\w*|clients?|fiverr|upwork|internships?|salary", "نوکری|ملازمت|فری ?لانس|آمدنی|کمائی|کما سک|کلائنٹ"),
  PARTNER: rx("registered (?:with|by|academy|company|institut\\w*)|government|govt|licen[sc]ed|legal(?:ly)?|anthropic|official(?:ly)?|affiliat\\w*|partners?(?:hip)?|accredit\\w*|recogni[sz]ed|registered academy|hec", "اینتھروپک|سرکاری|منظور شدہ"),
  FOUNDER: rx("(?:muhammad |sir )?ejaz|founders?|owner|ceo|who (?:runs|started|created?|made|founded|teaches|will teach|is teaching)|malik|bani|instructors?|teachers?|trainers?|tutors?|ustaa?d|sir ka naam|kaun (?:parhat\\w*|sikhat\\w*|parhay\\w*)", "بانی|مالک|استاد|ٹیچر|انسٹرکٹر|ٹرینر|کون پڑھ"),
  CONTACT: rx("contact|phone number|(?:academy|aida|whatsapp|your|ka|reception|mobile|helpline) (?:ka )?(?:number|no)|numbers?|email|e mail|call you|reception|rabta|raabta|helpline|get in touch", "رابطہ|نمبر|ای میل|ریسپشن"),
  PORTAL: rx("(?:student )?portal|activation(?: code)?|access code|(?:enter|redeem|use|dal\\w*|daal\\w*) .{0,12}code|code (?:kahan|kaha|dal\\w*|daal\\w*)|sign ?in|log ?in|google account|gmail", "پورٹل|ایکٹیویشن|لاگ ان|سائن ان|جی میل"),
  LEADFINDER: rx("lead ?finder|lead generation|leads|(?:find|get) (?:new )?(?:clients|customers)|google maps|search(?:es)? pack|(?:five|5|buy|free|more) searches|clients? kaise", "لیڈ فائنڈر|گاہک تلاش"),
  IDENTITY: rx("who (?:are|r) (?:you|u)|are (?:you|u) (?:a |an )?(?:human|robot|bot|real|person|ai|machine)|your name|what are you|(?:aap|ap|tum) (?:kaun|kon)|who creates? you", "آپ کون|کیا آپ انسان|آپ کا نام"),
  // Time
  BUSY: rx("busy|occupied|not free|not available|masroof|exams?|travel+ing|tour|trip|vacation|holidays?|umrah|hajj|out of (?:town|city|country)|safar", "مصروف|امتحان|سفر"),
  DATE: rx(`\\d{1,2}(?:st|nd|rd|th)? (?:of )?(?:${MONTH})|(?:january|february|april|june|july|august|september|october|november|december)(?: \\d{1,2}(?:st|nd|rd|th)?)?|(?:in|after|until|till|from|since|by) (?:${MONTH})`, URDU_MONTHS.join("|")),
  LATER: rx("next (?:month|week|year)|agl[ea] (?:mahin\\w*|haft\\w*|saal)|after (?:that|this date|then|it|my \\w+|the exams?|eid|ramadan|ramzan|exams?|some time|a few \\w+|(?:one|two|three|\\d+) (?:weeks?|months?|days?))|in (?:a few|one|two|three|\\d+) (?:weeks|months|week|month)|later|afterwards?|us ke baad|iske baad|is ke baad|(?:do|teen|aik|ek|\\d+) (?:hafte|mahine|din) baad|eid ke baad|ramzan ke baad|exams? ke baad|baad mein", "اس کے بعد|بعد میں|اگلے (?:مہینے|ماہ|ہفتے)|عید کے بعد|امتحان(?:وں|ات)? کے بعد"),
} satisfies Record<string, RegExp>;

export type Concept = keyof typeof CONCEPTS;
type Set_ = ReadonlySet<Concept>;

/** Longer words visitors often misspell; a one-letter slip is corrected before matching. */
const SPELLING = "certificate schedule admission discount concession instalment installment refund laptop physical register registration duration timing payment lahore beginner experience programme curriculum recording freelancing website lifetime material requirement available information employee assistant automation subscription preparation classroom evening".split(" ");

/** True when two words differ by one letter added, dropped, changed or swapped. */
function oneSlip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1) || (ra.length > 1 && ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
}

/** Normalised text with small spelling mistakes in key words corrected. */
export function readable(message: string): string {
  return normalise(message)
    .replace(/\bgood (?:morning|afternoon|evening|night|day)\b/g, " ")
    .split(" ")
    .map((w) => {
      if (w.length < 6 || SPELLING.includes(w)) return w;
      const plural = w.endsWith("s") ? w.slice(0, -1) : w;
      if (SPELLING.includes(plural)) return w;
      return SPELLING.find((s) => s[0] === w[0] && oneSlip(plural, s)) ?? w;
    })
    .join(" ")
    .trim();
}

const ADULT_AGE = /\b(?:i am|i m|im|age|aged|umar|umr) (?:\S+ ){0,3}?(?:1[89]|[2-9]\d)\b|\b(?:1[89]|[2-9]\d) (?:years? old|yrs? old|saal (?:ka|ki|ke)|saal umar|year old)\b|عمر (?:\S+ ){0,3}?(?:1[89]|[2-9]\d)(?!\d)|(?:1[89]|[2-9]\d) سال (?:کا|کی|کے|عمر)/;
const OLDER = /\b(?:too old|so old|old age|older (?:person|people|adult|man|woman|learner)|retired|senior citizens?|bu+rh[aie]|bu+dh[aie]|umar (?:zyada|ziada|bohat|kaafi)|zyada umar|ziada umar)\b|بوڑھ|عمر (?:زیادہ|بہت|کافی)|زیادہ عمر|ریٹائر/;
const FEARS = /\b(?:scared|afraid|nervous|worried|anxious|not confident|too late|slow|dar+|pareshan|mushkil|nahi (?:se+kh|si+kh)\w*|(?:se+kh|si+kh) nahi)\b|ڈر|پریشان|مشکل|سیکھ نہیں|نہیں سیکھ/;
const LEARNING = /\b(?:learn\w*|study|understand|se+kh\w*|si+kh\w*|computers?|ai|technology|tech|technical)\b|سیکھ|کمپیوٹر|(?<!\S)اے آئی/;
const digits = (t: string) => t.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15));

/** The visitor says they are 18 or over, or speaks of being old. Nothing in the message is about a minor. */
export function isAdult(message: string): boolean {
  const text = digits(normalise(message));
  return (ADULT_AGE.test(text) || OLDER.test(text)) && !CONCEPTS.UNDER18.test(text);
}

/** An adult unsure whether they can learn this: too old, afraid, new to computers. */
export function adultLearningConcern(message: string): boolean {
  const text = digits(normalise(message));
  if (CONCEPTS.UNDER18.test(text)) return false;
  return OLDER.test(text) || (LEARNING.test(text) && (ADULT_AGE.test(text) || FEARS.test(text))) || CONCEPTS.NOVICE.test(text);
}

export function conceptsIn(message: string): Set<Concept> {
  const text = readable(message);
  const found = new Set((Object.keys(CONCEPTS) as Concept[]).filter((k) => CONCEPTS[k].test(text)));
  // "I'm 50, can I learn this?" asks whether beginners are welcome, not for the age rule or the syllabus.
  if (adultLearningConcern(message)) {
    found.add("NOVICE");
    found.delete("AGE");
  }
  // "Group A" is a Lahore class group, not a students' WhatsApp group.
  if (found.has("GROUPAB") && !/whatsapp|واٹس/.test(text)) found.delete("SUPPORT");
  // "I'm a teacher" is about the visitor, not AIDA's instructor.
  if (/\b(?:i am|i m|im|as) (?:a |an |the )?(?:\w+ )?(?:teacher|trainer|tutor|owner|instructor)\b/.test(text)) found.delete("FOUNDER");
  // "Is AIDA registered with…?" asks about recognition, not how to register.
  if (/\bregistered (?:with|by|academy|company|institut\w*)\b/.test(text)) found.delete("JOIN");
  // "Which tablet should I take for a headache?" is about medicine.
  if (/\b(?:headache|fever|pain|medicine|dard|bukhar|dawai?)\b|درد|بخار|دوا/.test(text)) found.delete("LAPTOP");
  // Lahore named only as the place it is not about ("other than Lahore").
  if (/\b(?:other than|besides|except|apart from|outside(?: of)?) lahore\b|\blahore (?:ke|k|se) (?:ilawa|alawa|elawa|bahar)\b|لاہور (?:کے علاوہ|سے باہر)/.test(text)) found.delete("LAHORE");
  if (/\b(?:lost my|no|without a) job\b/.test(text)) found.delete("WORKDAY");
  // "Mobile number" and "WhatsApp number" ask for contact details, not about devices.
  if (/\b(?:mobile|phone) (?:number|no)\b/.test(text)) found.delete("LAPTOP");
  if (found.has("NOVICE") && !/\b(?:laptops?|mobiles?|phone|tablet|buy|kharid\w*)\b|لیپ ٹاپ|موبائل|خرید/.test(text)) found.delete("LAPTOP");
  // "I have a job" says when the visitor is free; it does not ask about careers.
  if (found.has("WORKDAY") && !/\b(?:get|find|freelanc\w*|earn\w*|career)\b/.test(text)) found.delete("JOB");
  // "Teach me in Urdu please" etc. is about language; "learn to build" is about building.
  if (found.has("CLAUDEPRO") && !/\bfees?\b|فیس/.test(text)) found.delete("FEE");
  // "How many days is the course?" asks its length, not its weekdays.
  if (found.has("DURATION") && !CONCEPTS.SCHEDULE.test(text.replace(new RegExp(CONCEPTS.DURATION.source, "g"), " "))) found.delete("SCHEDULE");
  // A stated goal such as "find clients on Google Maps" belongs to the Lead Finder.
  if (found.has("LEADFINDER")) found.delete("JOB");
  return found;
}

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

interface Rule {
  /** The answer's name in the knowledge base, or "section:<key>" for a whole section's short answer. */
  id: string;
  /** How strongly the ideas match this question (0 = not at all). */
  score: (has: (...any: Concept[]) => boolean) => number;
  /** Ideas this answer deals with, so they are not answered a second time. */
  uses: Concept[];
}

const RULES: Rule[] = [
  { id: "identity", score: (h) => (h("IDENTITY") ? 99 : 0), uses: ["IDENTITY", "ABOUT", "FOUNDER"] },
  { id: "section:leadfinder", score: (h) => (h("LEADFINDER") ? 97 : 0), uses: ["LEADFINDER", "FEE", "PAYHOW", "JOB"] },
  { id: "refund", score: (h) => (h("REFUND") ? 96 : 0), uses: ["REFUND", "FEE", "PAYHOW", "WHENSTART", "AFTERCOURSE", "JOIN"] },
  { id: "join-later", score: (h) => ((h("DATE", "LATER", "ONGOING") && h("JOIN", "ONGOING")) || (h("DATE", "LATER") && h("BUSY", "STUDY") && !h("MISS")) ? 95 : 0), uses: ["DATE", "LATER", "ONGOING", "JOIN", "BUSY", "WHENSTART", "WHEN", "ONLINE", "PHYSICAL", "LAHORE", "ABROAD", "SCHEDULE", "STUDY", "SEAT", "WORKDAY"] },
  { id: "instalments", score: (h) => (h("INSTALMENT") ? 94 : 0), uses: ["INSTALMENT", "FEE", "PAYHOW", "JOIN"] },
  { id: "discount", score: (h) => (h("DISCOUNT") ? 93 : 0), uses: ["DISCOUNT", "FEE", "PAYHOW", "JOIN", "SUPPORT"] },
  { id: "three-claude", score: (h) => (h("CLAUDE3") ? 92 : 0), uses: ["CLAUDE3", "CLAUDEPRO", "INCLUDED", "LEARN", "INFO", "PARTNER"] },
  { id: "claude-pro", score: (h) => (h("CLAUDEPRO") ? 91 : 0), uses: ["CLAUDEPRO", "FEE", "NEEDS", "REQUIRE", "JOIN"] },
  { id: "attendance", score: (h) => (h("ATTENDANCE") && !h("MISS") ? 91 : 0), uses: ["ATTENDANCE", "CERTIFICATE", "NEEDS", "REQUIRE", "STUDY", "SCHEDULE", "ONLINE", "JOIN"] },
  { id: "certificate-missed", score: (h) => (h("MISS") && h("CERTIFICATE", "ATTENDANCE") ? 91 : 0), uses: ["CERTIFICATE", "MISS", "ATTENDANCE", "STUDY", "MATERIALS", "DURATION", "SCHEDULE", "NEEDS", "REQUIRE", "AFTERCOURSE", "JOIN"] },
  { id: "partner", score: (h) => (h("PARTNER") && !h("SUPPORT", "PORTAL") ? 90 : 0), uses: ["PARTNER", "CERTIFICATE", "ABOUT"] },
  { id: "section:portal", score: (h) => (h("PORTAL") ? 90 : 0), uses: ["PORTAL", "MATERIALS", "INFO", "CONTACT"] },
  { id: "under-18", score: (h) => (h("UNDER18") ? 90 : 0), uses: ["UNDER18", "AGE", "JOIN", "BEGINNER", "STUDY"] },
  { id: "register-info", score: (h) => (h("INFOFIELDS") && h("JOIN", "REQUIRE") && !h("CERTIFICATE") ? 89 : 0), uses: ["INFOFIELDS", "INFO", "JOIN", "NEEDS", "REQUIRE", "SEAT"] },
  { id: "one-to-one", score: (h) => (h("ONETOONE") ? 89 : 0), uses: ["ONETOONE", "FEE", "ONLINE", "PHYSICAL"] },
  { id: "career", score: (h) => (h("JOB") ? 89 : 0), uses: ["JOB", "AFTERCOURSE", "BENEFIT", "SKILLS", "WORKDAY", "LEARN"] },
  { id: "section:founder", score: (h) => (h("FOUNDER") ? 88 : 0), uses: ["FOUNDER", "CONTACT", "ABOUT", "LEARN"] },
  { id: "certificate", score: (h) => (h("CERTIFICATE") ? 88 : 0), uses: ["CERTIFICATE", "NEEDS", "REQUIRE", "AFTERCOURSE", "JOIN", "INCLUDED"] },
  { id: "project-files", score: (h) => (h("PROJECTFILES") && !h("LIFETIME") ? 87 : 0), uses: ["PROJECTFILES", "MATERIALS", "AFTERCOURSE"] },
  { id: "lifetime", score: (h) => (h("LIFETIME") || (h("MATERIALS") && h("INCLUDED")) ? 87 : 0), uses: ["LIFETIME", "MATERIALS", "INCLUDED", "AFTERCOURSE", "PROJECTFILES"] },
  { id: "recording", score: (h) => (h("RECORDING") ? 87 : 0), uses: ["RECORDING", "MISS", "MATERIALS", "ONLINE"] },
  { id: "materials-after", score: (h) => (h("MATERIALS") ? (h("AFTERCOURSE", "DURATION") ? 87 : 60) : 0), uses: ["MATERIALS", "AFTERCOURSE", "SUPPORT", "DURATION"] },
  { id: "miss-class", score: (h) => (h("MISS") ? 86 : 0), uses: ["MISS", "ONLINE", "SCHEDULE", "LATER"] },
  { id: "laptop", score: (h) => (h("LAPTOP") ? 86 : 0), uses: ["LAPTOP", "NEEDS", "REQUIRE", "ONLINE", "STUDY", "JOIN", "BEGINNER"] },
  { id: "build-agent", score: (h) => (h("AGENT") ? 85 : 0), uses: ["AGENT", "BUILD", "BEGINNER", "LEARN", "SKILLS", "AUTOMATION", "WEBSITE"] },
  { id: "pay-how", score: (h) => (h("PAYHOW") ? 85 : 0), uses: ["PAYHOW", "FEE", "INFO", "CONTACT", "JOIN", "SCHEDULE"] },
  { id: "fee-included", score: (h) => (h("FEE") && h("INCLUDED") ? 85 : 0), uses: ["FEE", "INCLUDED", "ONLINE", "PHYSICAL", "LAHORE", "ABROAD"] },
  { id: "fee", score: (h) => (h("FEE") ? 84 : 0), uses: ["FEE", "ONLINE", "PHYSICAL", "LAHORE", "ABROAD", "INFO"] },
  { id: "technical-topics", score: (h) => (h("TECH") ? 84 : 0), uses: ["TECH", "LEARN", "INCLUDED", "BEGINNER"] },
  { id: "language", score: (h) => (h("LANGUAGE") ? 84 : 0), uses: ["LANGUAGE", "LEARN"] },
  { id: "batch-size", score: (h) => (h("BATCHSIZE") ? 84 : 0), uses: ["BATCHSIZE"] },
  { id: "seat", score: (h) => (h("SEAT") ? 83 : 0), uses: ["SEAT", "JOIN"] },
  // A branch, campus or classroom anywhere but Lahore: say where the classrooms are, never "yes".
  { id: "other-place", score: (h) => (h("BRANCH") && !h("LAHORE", "ADDRESS") ? 83 : h("OTHERCITY", "ABROAD") && h("BRANCH", "PHYSICAL") && !h("ONLINE", "CHANGE") ? 83 : h("OTHERCITY") && !h("ONLINE", "HOWJOIN", "SCHEDULE", "EVENING") ? 76.7 : 0), uses: ["BRANCH", "OTHERCITY", "ABROAD", "PHYSICAL", "LAHORE", "ONLINE", "COURSE", "WHEN", "WHENSTART", "JOIN", "STUDY"] },
  // The online time is set: asking to move it is not asking what it is.
  { id: "online-time", score: (h) => (h("ONLINE") && !h("PHYSICAL", "LAHORE", "WEEKEND") && ((h("CHANGE") && h("SCHEDULE", "WHEN", "EVENING", "CLOCK")) || (h("CLOCK") && h("JOIN", "STUDY", "COURSE"))) ? 82.6 : 0), uses: ["ONLINE", "CHANGE", "CLOCK", "SCHEDULE", "WHEN", "EVENING", "JOIN", "STUDY", "WORKDAY", "BUSY"] },
  { id: "schedule-online", score: (h) => (h("ONLINE") && h("WEEKEND") && h("CLOCK") ? 82.5 : 0), uses: ["ONLINE", "WEEKEND", "CLOCK", "SCHEDULE", "WHEN", "EVENING"] },
  { id: "practice-days", score: (h) => (h("PRACTICE") ? 83 : 0), uses: ["PRACTICE", "SCHEDULE", "WEEKEND", "ONLINE"] },
  { id: "schedule-physical", score: (h) => (h("GROUPAB") ? 83 : 0), uses: ["GROUPAB", "PHYSICAL", "LAHORE", "SCHEDULE", "WHEN", "INFO"] },
  { id: "physical-evening", score: (h) => (h("EVENING") && h("PHYSICAL", "LAHORE") && !h("ONLINE") ? 82 : 0), uses: ["EVENING", "PHYSICAL", "LAHORE", "SCHEDULE", "WORKDAY", "JOIN", "STUDY", "WHEN", "BUSY"] },
  { id: "weekend", score: (h) => (h("WEEKEND") ? 82 : 0), uses: ["WEEKEND", "SCHEDULE", "ONLINE", "PHYSICAL", "LAHORE", "WORKDAY", "BUSY"] },
  { id: "address", score: (h) => ((h("ADDRESS") && !h("ONLINE")) || (h("BRANCH") && h("LAHORE")) ? 81 : 0), uses: ["ADDRESS", "BRANCH", "PHYSICAL", "LAHORE", "CONTACT", "ABOUT"] },
  { id: "next-batch", score: (h) => (h("WHENSTART") ? 81 : 0), uses: ["WHENSTART", "WHEN", "DATE", "JOIN", "SCHEDULE", "ONLINE", "PHYSICAL", "LAHORE", "LATER"] },
  { id: "schedule", score: (h) => (h("ONLINE") && h("PHYSICAL", "LAHORE") && h("SCHEDULE", "WHEN") ? 81 : 0), uses: ["ONLINE", "PHYSICAL", "LAHORE", "SCHEDULE", "WHEN", "DURATION"] },
  { id: "schedule-online", score: (h) => (h("ONLINE", "ABROAD", "OTHERCITY") && h("SCHEDULE", "WHEN", "EVENING") ? 80 : 0), uses: ["ONLINE", "ABROAD", "OTHERCITY", "SCHEDULE", "WHEN", "EVENING", "WORKDAY", "STUDY"] },
  { id: "schedule-physical", score: (h) => (h("PHYSICAL", "LAHORE") && h("SCHEDULE", "WHEN") ? 80 : 0), uses: ["PHYSICAL", "LAHORE", "SCHEDULE", "WHEN", "STUDY"] },
  { id: "evening", score: (h) => (h("EVENING") ? 79 : h("WORKDAY") && h("COURSE", "JOIN", "STUDY", "SCHEDULE") ? 66 : 0), uses: ["EVENING", "WORKDAY", "SCHEDULE", "WHEN", "STUDY", "JOIN", "BUSY"] },
  { id: "schedule", score: (h) => (h("SCHEDULE") || (h("WHEN") && h("COURSE")) ? 78 : 0), uses: ["SCHEDULE", "DURATION", "WHEN"] },
  { id: "duration", score: (h) => (h("DURATION") ? 77.5 : 0), uses: ["DURATION", "ONLINE", "PHYSICAL", "LAHORE"] },
  { id: "class-length", score: (h) => (h("CLASSLENGTH") ? 82 : 0), uses: ["CLASSLENGTH", "DURATION", "SCHEDULE", "ONLINE", "PHYSICAL", "LAHORE", "WORKDAY"] },
  { id: "abroad", score: (h) => (h("ABROAD") && !h("BUSY") ? 77 : 0), uses: ["ABROAD", "ONLINE", "JOIN", "STUDY", "COURSE"] },
  { id: "online-available", score: (h) => (h("OTHERCITY") ? 76.5 : 0), uses: ["OTHERCITY", "ONLINE", "PHYSICAL", "LAHORE", "STUDY", "JOIN", "COURSE"] },
  { id: "formats", score: (h) => (h("ONLINE") && h("PHYSICAL") ? 76 : 0), uses: ["ONLINE", "PHYSICAL", "LAHORE", "JOIN", "STUDY"] },
  { id: "physical-available", score: (h) => (h("PHYSICAL") || (h("LAHORE") && h("COURSE", "JOIN", "STUDY")) ? 75 : 0), uses: ["PHYSICAL", "LAHORE", "STUDY"] },
  { id: "after-course", score: (h) => (h("SUPPORT") ? (h("AFTERCOURSE") ? 86 : 74) : 0), uses: ["SUPPORT", "AFTERCOURSE", "MATERIALS"] },
  { id: "build-website", score: (h) => (h("WEBSITE") ? 74 : 0), uses: ["WEBSITE", "BUILD", "LEARN", "SKILLS", "BEGINNER"] },
  { id: "automation", score: (h) => (h("AUTOMATION") ? 73 : 0), uses: ["AUTOMATION", "LEARN", "SKILLS"] },
  { id: "skills", score: (h) => (h("SKILLS") ? 73 : 0), uses: ["SKILLS", "AFTERCOURSE", "LEARN", "BENEFIT", "BUILD"] },
  { id: "benefits", score: (h) => (h("BENEFIT") ? 72 : 0), uses: ["BENEFIT", "AFTERCOURSE", "JOIN", "LEARN"] },
  { id: "any-age", score: (h) => (h("AGE") ? 72 : 0), uses: ["AGE", "JOIN", "LEARN", "BEGINNER"] },
  { id: "beginner", score: (h) => (h("NOVICE") ? 85.5 : h("BEGINNER") ? 71 : 0), uses: ["NOVICE", "BEGINNER", "BENEFIT", "ONLINE", "JOIN", "LEARN", "NEEDS", "REQUIRE", "STUDY"] },
  { id: "learn", score: (h) => (h("LEARN") ? 70 : 0), uses: ["LEARN", "INFO", "AFTERCOURSE"] },
  { id: "about", score: (h) => (h("ABOUT") ? 82 : 0), uses: ["ABOUT", "INFO", "COURSE"] },
  { id: "online-available", score: (h) => (h("ONLINE") ? 65 : 0), uses: ["ONLINE", "STUDY"] },
  { id: "section:contact", score: (h) => (h("CONTACT") ? 64 : 0), uses: ["CONTACT", "INFO"] },
  { id: "register", score: (h) => (h("HOWJOIN") ? 78.5 : h("JOIN") ? 62 : 0), uses: ["HOWJOIN", "JOIN", "INFO", ...(["ABROAD", "OTHERCITY", "ONLINE"] as const)] },
  { id: "requirements", score: (h) => (h("NEEDS") ? 63 : h("REQUIRE") && h("COURSE") && !h("INFO") ? 61 : 0), uses: ["NEEDS", "REQUIRE", "JOIN"] },
  { id: "after-course", score: (h) => (h("AFTERCOURSE") ? 58 : 0), uses: ["AFTERCOURSE"] },
  { id: "next-batch", score: (h) => (h("DATE") && h("COURSE") ? 57 : 0), uses: ["DATE"] },
  { id: "overview", score: (h) => (h("INFO") && h("COURSE") ? 50 : 0), uses: ["INFO"] },
];

/** Ideas that only describe a question; on their own they are not one. */
const SUPPORTING: ReadonlySet<Concept> = new Set<Concept>(["COURSE", "INFO", "BUILD", "REQUIRE", "INCLUDED", "WHEN", "STUDY", "BUSY", "WORKDAY", "AFTERCOURSE", "LATER", "JOIN", "HOWJOIN", "CHANGE", "CLOCK"]);
const PLACES: ReadonlySet<Concept> = new Set<Concept>(["ONLINE", "PHYSICAL", "LAHORE", "ABROAD", "OTHERCITY"]);
/** Two questions in one message are joined by one of these. */
const JOINED = /[,;،؛]|[?؟].*\S|\b(?:and|also|plus|as well as|aur|or|ya)\b|اور|یا/i;

/** Every question the ideas amount to, most precise first (at most two). */
export function questionsFor(concepts: Set_, mayHaveTwo: boolean, text = ""): string[] {
  const best = (c: Set_) => {
    const has = (...any: Concept[]) => any.some((x) => c.has(x));
    return RULES.map((rule) => ({ rule, score: rule.score(has) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score)[0]?.rule;
  };
  const first = best(concepts);
  if (!first) return [];
  if (!mayHaveTwo) return [first.id];
  const rest = new Set([...concepts].filter((c) => !first.uses.includes(c)));
  if (![...rest].some((c) => !SUPPORTING.has(c))) return [first.id];
  const second = best(rest);
  if (!second || second.id === first.id) return [first.id];
  // Answer in the order the visitor asked.
  const at = (rule: Rule, among: Set_) => Math.min(...rule.uses.filter((c) => among.has(c) && !SUPPORTING.has(c)).map((c) => text.search(CONCEPTS[c])).filter((i) => i >= 0));
  return at(second, rest) < at(first, concepts) ? [second.id, first.id] : [first.id, second.id];
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

export interface Understanding {
  /** Names of the answers this message asks for (empty when it is not recognised). */
  questions: string[];
  concepts: Set<Concept>;
  /** True when earlier messages were needed to understand this one. */
  followUp: boolean;
}

const CONTINUES = /^(?:and|also|what about|how about|or|then|so|but|ok(?:ay)?(?: so| and| then)?|aur|phir|to phir|lekin)\b|^(?:اور|پھر|لیکن)/;
const REFERS_BACK = /\b(?:it|that|this|them|those|these|same|there|one|is ?ka|is ?ki|is ?ke|us ?ka|us ?ki|us ?ke|is ?mein|us ?mein|wo|woh|yeh|ye)\b|اس|یہ|وہ/;
/** "Is it the same for online?" is about what was just discussed. */
const ABOUT_IT = /^(?:is|are|does|do|will|can) (?:it|this|that|they)\b/;
/** Answers whose wording depends on whether the visitor means online or Lahore classes. */
const BY_PLACE = new Set(["schedule", "evening"]);
const FILLER = new Set("and also what about how or then so but ok okay is are was the a an it that this them those these same there one for in on at of to do does did can could will would i you we my your me please get have has with much more aur phir lekin kya kia hai hain ho which what when where why who whose exactly two three both all really sure ka ki ke ko se mein main bhi tou to iska iski uska uski yeh ye woh wo wala wali any if be".split(" "));

const COURSE_WORDS = new Set("ai artificial intelligence claude aida students student topic topics subject subjects thing things everything basics tools tool skills new also teach taught teaches teaching learn learning cover covers covered covering include included curriculum syllabus content course courses class classes programme program training module modules here give about sikhate sikhati sikhaya sikhayenge seekhne seekh sakta sakte sakti jata jate hoga practical real use using first start".split(" "));

/** Everyday words that carry no question of their own, in the three languages. */
const PLAIN = new Set("am been being were had may might should must shall let lets just also too very quite only even still already now then here today tomorrow yesterday tonight soon again please pls plz kindly sir madam maam bhai sister brother dear hello hi hey salam assalam alaikum aoa aslam walaikum thanks thank yes no not don t s m re ll ve d want wants wanted need needs like likes know think see say said tell told ask asking asked question questions answer help give given take taken go going come coming make makes made become possible able available exact exactly really actually though because since while during before after into over under up down out off as by from their his her hers its he she they people person someone anyone everyone everything anything something nothing other another more most less many few some every each own such than way ways kind type sort thing things lot bit good great fine best better sure right first second third last next new old one two three four five live living lives based staying currently interested interest hope hoping wondering start starts started starting begin end ends ended week weeks month months year years day days hour hours mujhe mujh muje mera meri mere hum ham hamara hamari aap ap apka apki apke aapka aapki aapke tum yahan wahan abhi bas sirf koi kuch kuchh kahin nahi nahin na ne par pe per tak liye lye wajah saath sath jo jab tab agar ager magar lekin warna hoon hun hu hain ho hoga hogi honge hota hoti hote hua hui hue tha thi the raha rahi rahe karna karni karne karta karti karte karo karen karein kar kr karke karwa karwana lena leni lene le lo deni dena dene de do den dein diya di liya li sakta sakti sakte sakoon sakun sakunga chahta chahti chahte chahiye chahie chaiye milega milegi milta milti milte mil jayega jayegi jaye jata jati jate gaya gayi gaye ja jaa aana aata aati aa bataen batao batayein bata dijiye zara plzz janab ji haan han acha achha theek thik bohat bahut zyada thora thoda kitna kitni kitne kaun kon konsa kaunsa kaisa kaisi rehta rehti rehte aaj kal parson pehle pehla baad andar bahar aida ask asking chat website page site im us offer offers pay paid paying payment send sent needed name names several receive received receiving complete completing completion final cannot cant until till problem back friend friends money work works working approved provide provided suitable learners suits half catch late date open happens happen policy previous preparation pata laga kaise kese kahan shuru agla teen dono ya karun karoon doon loon lose hold explain difference between allowed says share keep least hmm nvm seems doosra doosri dusra dusri dosra computers lectures mean mark confirm pakki pakka chal chalega".split(" "));
const PLAIN_URDU = new Set("کیا کی کا کے کو میں سے پر نے ہے ہیں ہو ہوں ہوگا ہوگی ہوتی ہوتا ہوتے ہوا تھا تھی آپ آپکا میرا میری میرے مجھے ہم ہمارا یہ وہ اس ان اور یا تو بھی ہی اگر لیکن کہ جو جب کوئی کچھ کسی کر کرنا کرنے کرتے کرتا کرتی کریں کیسے کب کہاں کون کتنا کتنی کتنے کتنی سکتا سکتی سکتے سکوں گا گی گے دے دیں دینا لے لینا لیں جا جائے جاتا جاتی گیا گئی ملے ملتا ملتی ملتے مل گا چاہیے چاہتا چاہتی ہاں نہیں جی ایک دو تین تک لیے ساتھ بعد پہلے اب آج کل رہا رہی رہے رہتا رہتی رہتے والا والی والے براہ کرم مہربانی دوسرا دوسری دوسرے پھر ابھی شروع نام کس کن لوں جمع کرا دی بتائیں بتا بتائیے السلام علیکم وعلیکم بھائی صاحب صرف بہت زیادہ کم ضرور AIDA aida".split(" "));

/**
 * Words in the message that none of the known ideas accounts for ("parking", "lunch", "visa"). When there are
 * any, the recognised idea may be only part of the question, so its answer must not be given as a plain yes.
 */
export function notUnderstood(message: string): string[] {
  const text = readable(message);
  const known = Object.values(CONCEPTS).flatMap((p) => [...text.matchAll(new RegExp(p.source, "g"))].map((m) => [m.index, m.index + m[0].length]));
  const words = [...text.matchAll(/\S+/g)].filter((m) => !known.some(([from, to]) => from < m.index + m[0].length && to > m.index)).map((m) => m[0]);
  return [...new Set(words)].filter((w) => w.length > 1 && !/^\d+$/.test(w) && !FILLER.has(w) && !PLAIN.has(w) && !COURSE_WORDS.has(w) && !PLAIN_URDU.has(w));
}

/** A yes/no question about being taught something that none of the known ideas covers. */
function asksAboutOtherSubject(plain: string): boolean {
  if (!/^(?:do|does|will|can|is|are|kya|and|also)\b.*\b(?:teach|taught|cover\w*|learn|includ\w*|sikha\w*|se+kh\w*)\b/.test(plain)) return false;
  return plain.split(" ").some((w) => w.length > 2 && !FILLER.has(w) && !COURSE_WORDS.has(w));
}

export function understand(message: string, previous: string[] = []): Understanding {
  let topic = new Set<Concept>();
  let place = new Set<Concept>();
  let result: Understanding = { questions: [], concepts: new Set(), followUp: false };

  for (const text of [...previous.slice(-8), message]) {
    const plain = readable(text);
    const own = conceptsIn(text);
    const ownTopics = [...own].filter((c) => !SUPPORTING.has(c));
    const words = plain.split(" ").filter(Boolean);
    const mayHaveTwo = JOINED.test(text.trim());
    const continues = CONTINUES.test(plain);
    let questions = questionsFor(own, mayHaveTwo, plain);
    let concepts = own;
    let followUp = false;

    // "Do you teach graphic design?": a subject the programme's topics don't mention.
    if (questions[0] === "learn" && asksAboutOtherSubject(plain)) questions = ["other-topic", ...questions.slice(1)];

    // "And in Lahore?", "online?": the earlier question, asked about another kind of class.
    const onlyPlace = ownTopics.length > 0 && ownTopics.every((c) => PLACES.has(c)) && !own.has("JOIN");
    // "What does it include?", "When?": makes sense only with what was asked before.
    const nothingUnknown = words.every((w) => FILLER.has(w)) || own.size > 0;
    const incomplete = questions.length === 0 && nothingUnknown && (continues || REFERS_BACK.test(plain) || words.length <= 3);
    if (topic.size && ((onlyPlace && (continues || words.length <= 4 || ABOUT_IT.test(plain))) || incomplete)) {
      const merged = new Set<Concept>([...[...topic].filter((c) => !(onlyPlace && PLACES.has(c))), ...own]);
      const together = questionsFor(merged, false);
      if (together.length) {
        questions = together;
        concepts = merged;
        followUp = true;
      }
    }
    // "What are the timings?" after asking about Lahore means the Lahore timings.
    if (questions.some((q) => BY_PLACE.has(q)) && place.size && ![...own].some((c) => PLACES.has(c))) {
      concepts = new Set<Concept>([...concepts, ...place]);
      questions = questionsFor(concepts, mayHaveTwo, plain);
      followUp = true;
    }

    const places = [...own].filter((c) => PLACES.has(c));
    if (places.length) place = new Set(places);
    if (questions.length) topic = new Set(concepts);
    result = { questions, concepts, followUp };
  }
  return result;
}

// ---------------------------------------------------------------------------
// "After 2 January", "next month"…
// ---------------------------------------------------------------------------

type Phrase = Record<"en" | "roman" | "urdu", string>;
const EVENTS: Array<[RegExp, Phrase]> = [
  [/\bnext month\b|\bagl[ea] mahin\w*|اگلے (?:مہینے|ماہ)/, { en: "next month", roman: "agle mahine", urdu: "اگلے مہینے" }],
  [/\bnext week\b|\bagl[ea] haft\w*|اگلے ہفتے/, { en: "next week", roman: "agle hafte", urdu: "اگلے ہفتے" }],
  [/\beid\b|عید/, { en: "after Eid", roman: "Eid ke baad", urdu: "عید کے بعد" }],
  [/\bram(?:adan|zan)\b|رمضان/, { en: "after Ramadan", roman: "Ramzan ke baad", urdu: "رمضان کے بعد" }],
  [/\bexams?\b|امتحان/, { en: "after your exams", roman: "apne exams ke baad", urdu: "اپنے امتحانات کے بعد" }],
  [/\b(?:tour|trip|travel\w*|safar|vacation|holidays?)\b|سفر/, { en: "after your trip", roman: "safar ke baad", urdu: "سفر کے بعد" }],
  [/\b(?:operation|surgery|recover\w*|better)\b|آپریشن/, { en: "when you feel better", roman: "sehatyab hone ke baad", urdu: "صحت یاب ہونے کے بعد" }],
];
const LATER: Phrase = { en: "at a later date", roman: "baad mein", urdu: "بعد میں" };

/** The time a visitor gives for joining, in the reply's language; earlier messages are used for "after that". */
export function whenPhrase(message: string, previous: string[] = []): Phrase {
  for (const text of [message, ...[...previous].reverse()]) {
    const t = normalise(text);
    const latin = t.match(new RegExp(`\\b(?:(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${MONTH})|(${MONTH}) (\\d{1,2})(?:st|nd|rd|th)?|(?:in|after|until|till|from|by) (${MONTH})(?: (\\d{1,2})(?:st|nd|rd|th)?)?)\\b`));
    const urduMonth = URDU_MONTHS.findIndex((m) => t.includes(m));
    if (latin || urduMonth >= 0) {
      const name = latin?.[2] ?? latin?.[3] ?? latin?.[5];
      const month = name ? MONTH_NAMES.findIndex((m) => m.toLowerCase().startsWith(name.slice(0, 3))) : urduMonth;
      const day = Number(latin?.[1] ?? latin?.[4] ?? latin?.[6] ?? (urduMonth >= 0 ? t.match(new RegExp(`(\\d{1,2}) ${URDU_MONTHS[urduMonth]}`))?.[1] : undefined)) || null;
      const en = `${day && day <= 31 ? `${day} ` : ""}${MONTH_NAMES[month]}`;
      const ur = `${day && day <= 31 ? `${day} ` : ""}${URDU_MONTHS[month]}`;
      const starts = /\b(?:from|on|in)\s+(?:the\s+)?(?:\d{1,2}(?:st|nd|rd|th)?\s+)?(?:of\s+)?[a-z]{3,9}\b/.test(t) && !/\b(?:after|until|till|tak|baad|busy)\b/.test(t);
      if (starts) return { en: `${day ? "from" : "in"} ${en}`, roman: day ? `${en} se` : `${en} mein`, urdu: day ? `${ur} سے` : `${ur} میں` };
      return { en: `after ${en}`, roman: `${en} ke baad`, urdu: `${ur} کے بعد` };
    }
    for (const [pattern, phrase] of EVENTS) if (pattern.test(t)) return phrase;
  }
  return LATER;
}

/** True when the message asks something, rather than only telling us something. */
export function isAsking(message: string): boolean {
  if (/[?؟]/.test(message)) return true;
  const t = normalise(message);
  return (
    /^(?:what|how|when|where|which|who|why|can|could|do|does|did|is|are|will|would|should|may|kya|kia|tell|please (?:tell|share|send|explain|guide))\b/.test(t) ||
    /\b(?:can i|could i|may i|should i|do i|will i|is it possible|tell me|let me know|how (?:do|can|much|long)|kya|kaise|kese|kitn[iea]|kab|kahan|kaun|bata\w*|mil sakt[aie]|ho sakt[aie])\b|کیا|کیسے|کتن|کب|کہاں|کون|بتا/.test(t)
  );
}

/** The question is whether something exists or is given: "Does the certificate have a QR code?" */
export const asksForAThing = (message: string) => /\b(?:is|are) there\b|\b(?:do|does|will|can|is|are)\b.*\b(?:have|has|get|provided?|gives?|includ\w+|comes? with)\b/.test(normalise(message));

/** A single short yes/no question: "Is there parking in Lahore?", "Kya class mein lunch milta hai?". */
export function isYesNo(message: string): boolean {
  const t = normalise(message);
  if (!isAsking(message) || t.split(" ").length > 14) return false;
  return !/\b(?:what|how|which|when|where|who|why|tell|kaise|kese|kab|kahan|kaun|konsa|kitn[aei])\b|کیسے|کب|کہاں|کون|کتن/.test(t);
}
