/* Hindi on the screen. The app itself always works in English: this file only replaces the words that are shown,
   so saved data, calculations, Excel files, the challan and the WhatsApp message do not change with the language. */
(function () {
  'use strict';
  var KEY = 'usc-lang', lang = 'en';
  try { if (localStorage.getItem(KEY) === 'hi') lang = 'hi'; } catch (e) { /* English */ }

  // one "English = Hindi" per line
  var WORDS = {}, add = function (text) {
    text.split('\n').forEach(function (line) { var i = line.indexOf(' = '); if (i > 0) WORDS[line.slice(0, i).trim()] = line.slice(i + 3).trim(); });
  };
  // menu, headings, common words
  add(`Dashboard = डैशबोर्ड
Vehicle Entry = गाड़ी एंट्री
Dispatch / Sales = रजिस्टर / बिक्री
Stock Management = स्टॉक
Customers / Parties = ग्राहक / पार्टी
Drivers / Transporters = ड्राइवर / ट्रांसपोर्टर
Payments = भुगतान
Expenses = खर्चे
Reports = रिपोर्ट
Price List (Material) = रेट लिस्ट
Price List = रेट लिस्ट
Settings = सेटिंग
Customer Ledger = ग्राहक खाता
Challan = चालान
Home = होम
Entry = एंट्री
More = और
Main = मुख्य मेनू
Quick = जल्दी वाला मेनू
Open menu = मेनू खोलें
Close = बंद करें
Welcome back. Here is today’s overview. = नमस्ते। आज का हाल यहाँ देखें।
Switch to light theme = उजली स्क्रीन करें
Switch to dark theme = गहरी स्क्रीन करें
Day Shift = दिन की शिफ्ट
Night Shift = रात की शिफ्ट
Both shifts = दोनों शिफ्ट
Day = दिन
Night = रात
Today = आज
Last 7 days = पिछले 7 दिन
This month = यह महीना
Last month = पिछला महीना
From = कब से
To = कब तक
Date = तारीख
Time = समय
Shift = शिफ्ट
Token = टोकन
Token No. = टोकन नं.
S.No = क्र.
Vehicle = गाड़ी
Vehicle No = गाड़ी नं.
Vehicle No. = गाड़ी नं.
Vehicle Number = गाड़ी नंबर
Party = पार्टी
Party Name = पार्टी का नाम
Party / Customer = पार्टी / ग्राहक
Customer = ग्राहक
Customers = ग्राहक
All customers = सभी ग्राहक
Material = माल
Material Name = माल का नाम
TON = टन
Qty = मात्रा
Quantity = मात्रा
Quantity / Weight = वज़न
Weight = वज़न
Royalty = रॉयल्टी
Dala = डाला
Rate = रेट
Amount = रकम
Mode = तरीका
Payment Mode = भुगतान का तरीका
Payment Type = भुगतान का तरीका
Place = जगह
Place / Destination = जगह / कहाँ जाना है
Driver = ड्राइवर
Driver Name = ड्राइवर का नाम
Transporter = ट्रांसपोर्टर
Remark = टिप्पणी
Remarks = टिप्पणी
Note = नोट
Name = नाम
Phone = फ़ोन
No phone = फ़ोन नंबर नहीं
Address = पता
Category = किस्म
Item = विवरण
Value = कुल
Total = कुल
Trips = ट्रिप
Sales = बिक्री
Stock = स्टॉक
Production = उत्पादन
Pending = बाकी
Settled = हिसाब बराबर
Outstanding = बाकी उधार
Advance = एडवांस
Paid ahead = पहले से जमा
Balance = बाकी
Billed = बिल
Paid = जमा
Debit = उधार
Credit = जमा
Particulars = विवरण
Opening = शुरू का
Opening balance = शुरू का बाकी
Opening Balance = शुरू का बाकी
Closing balance = आखिरी बाकी
Opening Stock = शुरू का स्टॉक
Inward = आवक
Outward = जावक
Inward (Production) = आवक (उत्पादन)
Outward (Sales) = जावक (बिक्री)
Cash = नकद
Bank Transfer = बैंक ट्रांसफर
Cheque = चेक
Credit (Bill) = उधार (बिल)
Bill Sale (Credit) = बिल वाली बिक्री (उधार)
Cash / GPay / UPI = नकद / GPay / UPI
Online / Bank = ऑनलाइन / बैंक
Malik = मालिक
Munshi = मुंशी
Work = काम
Person = व्यक्ति
Stopped = बंद है
Nothing here yet. = अभी यहाँ कुछ नहीं है।
or = या`);
  // buttons
  add(`Save = सेव करें
Cancel = रद्द करें
Edit = बदलें
Delete = हटाएँ
Remove = हटाएँ
Reset = साफ़ करें
Print = प्रिंट
Print / PDF = प्रिंट / PDF
Print / Save PDF = प्रिंट / PDF सेव
Export Excel = Excel निकालें
View All = सब देखें
All entries = सभी एंट्री
New Entry = नई एंट्री
New Vehicle Entry = नई गाड़ी एंट्री
Edit Vehicle Entry = गाड़ी एंट्री बदलें
Edit this entry = यह एंट्री बदलें
Save Entry = एंट्री सेव करें
Update Entry = बदलाव सेव करें
Save anyway = फिर भी सेव करें
More details = और जानकारी
‹ Prev day = ‹ पिछला दिन
Next day › = अगला दिन ›
‹ Back = ‹ वापस
‹ All customers = ‹ सभी ग्राहक
Back to customers = ग्राहकों पर वापस
Back to sales = रजिस्टर पर वापस
Back to the register = रजिस्टर पर वापस
Receive = पैसा लें
Receive Payment = पैसा जमा करें
Merge = जोड़ें
Merge Duplicates = दोहरे नाम जोड़ें
Merge Duplicate Customers = दोहरे नाम जोड़ें
Add Customer = ग्राहक जोड़ें
Edit Customer = ग्राहक बदलें
Add Driver = ड्राइवर जोड़ें
Edit Driver = ड्राइवर बदलें
Add Production = उत्पादन जोड़ें
Add Production (Inward) = उत्पादन जोड़ें (आवक)
Add Expense = खर्चा जोड़ें
Add Material = माल जोड़ें
Add Person = व्यक्ति जोड़ें
Add number = नंबर डालें
Save Prices = रेट सेव करें
Save Settings = सेटिंग सेव करें
Send on WhatsApp = WhatsApp पर भेजें
Send to someone else = किसी और को भेजें
Choose… = चुनें…
e.g. 6MM = जैसे 6MM
Later = बाद में
Download Backup = बैकअप डाउनलोड करें
Download Backup first = पहले बैकअप डाउनलोड करें
Restore Backup = बैकअप वापस लाएँ
Try again = फिर कोशिश करें`);
  // screens
  add(`Total Vehicles = कुल गाड़ियाँ
Total Quantity = कुल वज़न
Total Sales = कुल बिक्री
Total sales = कुल बिक्री
Today’s Material Sales = आज माल की बिक्री
Daily Production vs Sales = रोज़ का उत्पादन और बिक्री
Recent Vehicle Entries = हाल की गाड़ियाँ
No sales yet today. = आज अभी कोई बिक्री नहीं।
No entries yet. Add the first vehicle from = अभी कोई एंट्री नहीं। पहली गाड़ी यहाँ से डालें:
Same as weight = वज़न जितनी
TON × rate = टन × रेट
Rate (₹ per TON) = रेट (₹ प्रति टन)
Rate (₹ / TON) = रेट (₹ / टन)
Sale Rate = बिक्री रेट
Sale Rate (₹ / TON) = बिक्री रेट (₹ / टन)
Type the amount received = जितना पैसा मिला, वह लिखें
No entries for this date yet. = इस तारीख की अभी कोई एंट्री नहीं।
Only the Malik can change an entry of an earlier day. = पिछले दिन की एंट्री सिर्फ़ मालिक बदल सकता है।
Only the Malik can change an entry of an earlier day = पिछले दिन की एंट्री सिर्फ़ मालिक बदल सकता है
Only the Malik can do this = यह काम सिर्फ़ मालिक कर सकता है
. Check it and save, or press Reset. = । देखकर सेव करें, या "साफ़ करें" दबाएँ।
☀ Day Shift — Bill Sale (Credit) = ☀ दिन — बिल वाली बिक्री (उधार)
☀ Day Shift — Cash / GPay / UPI = ☀ दिन — नकद / GPay / UPI
☾ Night Shift — Bill Sale (Credit) = ☾ रात — बिल वाली बिक्री (उधार)
☾ Night Shift — Cash / GPay / UPI = ☾ रात — नकद / GPay / UPI
Total Entries = कुल एंट्री
Day Entries = दिन की एंट्री
Night Entries = रात की एंट्री
Total Weight = कुल वज़न
Total Dala = कुल डाला
Payment Summary = भुगतान का हिसाब
No payments. = कोई भुगतान नहीं।
Material Stock = माल का स्टॉक
Stock Trend — last 7 days = स्टॉक — पिछले 7 दिन
Production / Inward Log = उत्पादन / आवक की सूची
No production recorded. Use “Add Production” to record crushed output; opening stock is set in Price List. = अभी कोई उत्पादन नहीं लिखा। लिखने के लिए “उत्पादन जोड़ें” दबाएँ। शुरू का स्टॉक रेट लिस्ट में डलता है।
To receive = लेना है
Paid ahead by customers = ग्राहकों का पहले से जमा
Total (outstanding − advance) = कुल (बाकी − एडवांस)
Customer not found. = ग्राहक नहीं मिला।
Total Billed = कुल बिल
Credit sales = उधार बिक्री
Payments received = जमा हुआ पैसा
Payments Received = जमा हुआ पैसा
No transactions yet. = अभी कोई लेन-देन नहीं।
No drivers yet. They are also added automatically when you type a new driver name in a vehicle entry. = अभी कोई ड्राइवर नहीं। गाड़ी एंट्री में नया ड्राइवर लिखने पर वह यहाँ अपने आप जुड़ जाता है।
Received this month = इस महीने जमा
No payments recorded yet. = अभी कोई भुगतान नहीं लिखा।
Diesel = डीज़ल
Electricity = बिजली
Wages / Labour = मज़दूरी
Machine Repair = मशीन मरम्मत
Royalty / Govt Fees = रॉयल्टी / सरकारी फ़ीस
Transport = ढुलाई
Office = दफ़्तर
Other = अन्य
Expenses this month = इस महीने का खर्चा
Spent = खर्च
No expenses recorded yet. = अभी कोई खर्चा नहीं लिखा।
This month by category = इस महीने, किस्म के हिसाब से
Nothing this month. = इस महीने कुछ नहीं।
Paid by = कैसे दिया
Dispatched = बिका
Cash and Online = नकद और ऑनलाइन
Sales paid at once = तुरंत पैसे वाली बिक्री
Paid at once = तुरंत पैसा मिला
Net for these days = इन दिनों का कुल
Match the Cash column with the drawer: money already in it at the start of these days + this net. GPay, UPI, PhonePe, Paytm, bank and cheque are under Online / Bank. = नकद वाला खाना गल्ले से मिलाएँ: इन दिनों की शुरुआत में गल्ले का पैसा + यह कुल। GPay, UPI, PhonePe, Paytm, बैंक और चेक "ऑनलाइन / बैंक" में हैं।
Material-wise Sales = माल के हिसाब से बिक्री
Party-wise Sales = पार्टी के हिसाब से बिक्री
Shift-wise Quantity = शिफ्ट के हिसाब से वज़न
Daily Sales = रोज़ की बिक्री
Daily sales = रोज़ की बिक्री
Day-by-day = दिन-ब-दिन
Sales by Payment Type = भुगतान के हिसाब से बिक्री
Dala (not in the amounts above) = डाला (ऊपर की रकम में नहीं जुड़ा)
No sales in this period. = इन दिनों कोई बिक्री नहीं।
Price List (₹ per TON) & Opening Stock = रेट लिस्ट (₹ प्रति टन) और शुरू का स्टॉक
Entry not found. = एंट्री नहीं मिली।`);
  // two sentences that contain " = " themselves
  WORDS['Billed = opening balance + Credit (Bill Sale) entries. Cash, GPay and UPI sales are paid on the spot and do not add to the balance.'] = 'बिल = शुरू का बाकी + उधार (बिल) वाली एंट्री। नकद, GPay और UPI का पैसा उसी समय मिल जाता है, इसलिए बाकी में नहीं जुड़ता।';
  WORDS['Bill sale (Credit) amount = Weight (TON) × this rate, as in the Excel register. Cash entries can type their own amount.'] = 'बिल वाली बिक्री की रकम = वज़न (टन) × यह रेट, जैसे Excel रजिस्टर में है। नकद एंट्री में रकम खुद लिख सकते हैं।';
  // settings, backup, problems
  add(`Language = भाषा
Only for this phone or browser. Excel files, the challan and the WhatsApp message stay in English. = सिर्फ़ इसी फ़ोन या ब्राउज़र के लिए। Excel फ़ाइल, चालान और WhatsApp का मैसेज अंग्रेज़ी में ही रहेगा।
Company Details = कंपनी की जानकारी
Company Name = कंपनी का नाम
Tagline = टैगलाइन
Signed-in name = इस्तेमाल करने वाले का नाम
Next Token No. = अगला टोकन नं.
Excel Import / Export = Excel लाना / निकालना
Import your existing register: the daily-sheet workbook (sheets named = अपना पुराना रजिस्टर यहाँ लाएँ: रोज़ की शीट वाली फ़ाइल (जिसकी शीट के नाम
…) or a simple sheet with one row per vehicle. Use the template for the simple format. = … हैं) या एक सीधी शीट जिसमें हर गाड़ी की एक लाइन हो। सीधी शीट का नमूना नीचे से डाउनलोड करें।
Import Excel = Excel से लाएँ
Download Excel Template = Excel का नमूना डाउनलोड करें
Export Current Data = सारा डेटा Excel में निकालें
Data is stored in this browser only. Download a backup to move it to another phone or laptop. = डेटा सिर्फ़ इसी फ़ोन/ब्राउज़र में है। दूसरे फ़ोन या लैपटॉप पर ले जाने के लिए बैकअप डाउनलोड करें।
Download Backup (.json) = बैकअप डाउनलोड करें (.json)
Download copy from before the update = अपडेट से पहले की कॉपी डाउनलोड करें
Load Demo Data = नमूना डेटा डालें
Delete All Data = सारा डेटा हटाएँ
No backup taken on this device yet. = इस फ़ोन/ब्राउज़र पर अभी तक बैकअप नहीं लिया।
No backup yet. = अभी तक बैकअप नहीं लिया।
Newer changes are only on this device. = नए बदलाव सिर्फ़ इसी फ़ोन/ब्राउज़र में हैं।
Take a backup now and free some space on this device. = अभी बैकअप लें और फ़ोन में जगह खाली करें।
Nothing is being saved. = कुछ भी सेव नहीं हो रहा।
This browser is not letting the app store data. Do not enter real work here. = यह ब्राउज़र डेटा सेव नहीं करने दे रहा। यहाँ असली काम न लिखें।
Your last change was not kept. Download a backup now. = आपका आखिरी बदलाव सेव नहीं हुआ। अभी बैकअप डाउनलोड करें।
NOT SAVED — storage on this device is full or blocked = सेव नहीं हुआ — फ़ोन की जगह भर गई है या बंद है
NOT SAVED — storage on this device is full or blocked. = सेव नहीं हुआ — फ़ोन की जगह भर गई है या बंद है।
NOT SAVED — storage on this device is full or blocked. The form is still filled; download a backup from Settings. = सेव नहीं हुआ — फ़ोन की जगह भर गई है या बंद है। फ़ॉर्म भरा हुआ है; सेटिंग से बैकअप डाउनलोड करें।
Backup NOT SAVED — storage on this device is full or blocked = बैकअप सेव नहीं हुआ — फ़ोन की जगह भर गई है या बंद है
NOT SAVED — this entry was deleted in another window = सेव नहीं हुआ — यह एंट्री दूसरी विंडो में हटा दी गई
This record was deleted in another window = यह दूसरी विंडो में हटा दिया गया
Opening the register… = रजिस्टर खुल रहा है…
Saved data could not be read = सेव किया डेटा पढ़ा नहीं जा सका
Nothing has been deleted. = कुछ भी हटाया नहीं गया है।
The app has stopped so that it does not write over your old data. = ऐप रुक गया है, ताकि आपके पुराने डेटा के ऊपर कुछ न लिखे।
1. Download the damaged file and keep it safe. = 1. खराब फ़ाइल डाउनलोड करके संभाल कर रखें।
2. Restore your last backup. = 2. अपना आखिरी बैकअप वापस लाएँ।
Download damaged file = खराब फ़ाइल डाउनलोड करें
No backup? You can start with an empty register. The damaged data will be removed from this device. = बैकअप नहीं है? खाली रजिस्टर से शुरू कर सकते हैं। खराब डेटा इस फ़ोन से हट जाएगा।
Start with an empty register = खाली रजिस्टर से शुरू करें
The register could not be opened = रजिस्टर नहीं खुल सका
This browser did not let the app read its saved data. = ब्राउज़र ने सेव किया डेटा पढ़ने नहीं दिया।
1. Close other tabs of this app and press Try again. = 1. इस ऐप के बाकी टैब बंद करें और "फिर कोशिश करें" दबाएँ।
2. If it still fails, free some space on the phone and restart it. = 2. फिर भी न खुले तो फ़ोन में जगह खाली करके उसे बंद-चालू करें।
3. Do not use a private / incognito window. = 3. प्राइवेट / इन्कॉग्निटो विंडो में न खोलें।
Look around without saving = बिना सेव किए देखें
Unknown error = अनजान गड़बड़ी
WhatsApp will ask whom to send it to. = WhatsApp पूछेगा कि किसे भेजना है।`);
  add(`Use without internet = बिना इंटरनेट इस्तेमाल
Ready: this app opens without internet = तैयार: यह ऐप बिना इंटरनेट के भी खुलेगा
Not ready yet: open the app once with internet = अभी तैयार नहीं: एक बार इंटरनेट के साथ ऐप खोलें
Not available here. It works when the app is opened from its own https link. = यहाँ नहीं चलेगा। यह तब चलता है जब ऐप अपने https लिंक से खुले।
Use new version = नया वर्शन चलाएँ
A new version of the app is ready. = ऐप का नया वर्शन तैयार है।
Your data stays as it is. = आपका डेटा वैसा ही रहेगा।
Add to Home screen = होम स्क्रीन पर लगाएँ
To get an icon on the phone: open the browser menu and choose “Add to Home screen”. = फ़ोन पर आइकन लगाने के लिए: ब्राउज़र का मेनू खोलें और “होम स्क्रीन पर जोड़ें” (Add to Home screen) चुनें।`);
  add(`Change Record = बदलाव का रिकॉर्ड
Show = क्या दिखाएँ
Changed and deleted = बदला और हटाया हुआ
Everything, also new entries = सब कुछ, नई एंट्री भी
Find = खोजें
Vehicle, party, amount = गाड़ी, पार्टी, रकम
Loading… = आ रहा है…
Added = नया
Changed = बदला
Deleted = हटाया
Brought back = वापस लाया
Bring back = वापस लाएँ
Payment = भुगतान
Expense = खर्चा
Show older = पुराना दिखाएँ
Nothing found. = कुछ नहीं मिला।
No changes yet. = अभी कोई बदलाव नहीं।
It is already in the register = यह रजिस्टर में पहले से है
The change record could not be read. = बदलाव का रिकॉर्ड पढ़ा नहीं जा सका।
The whole register was replaced here. Older changes are not kept. = यहाँ पूरा रजिस्टर बदला गया था। उससे पुराने बदलाव नहीं रखे गए।
Without login every change carries the name written in Settings. To see who really did it, login has to be turned on. = बिना लॉगिन के हर बदलाव पर सेटिंग में लिखा नाम आता है। असल में किसने किया, यह देखने के लिए लॉगिन चालू करना होगा।`);
  // login
  add(`Login = लॉगिन
Log in = लॉगिन करें
Log out = लॉगआउट करें
Email or ID = ईमेल या ID
Password = पासवर्ड
Show password = पासवर्ड दिखाएँ
Internet is needed only for the first login on this phone. Forgot the password? A munshi should ask the Malik. The Malik can write their email above and = इंटरनेट सिर्फ़ इस फ़ोन पर पहली बार लॉगिन के लिए चाहिए। पासवर्ड भूल गए? मुंशी मालिक से पूछे। मालिक ऊपर अपना ईमेल लिखकर
get a reset email = नया पासवर्ड बनाने का ईमेल मँगाएँ
Loading the people list… = लोगों की सूची आ रही है…
Stop login = लॉगिन बंद करें
Allow again = फिर चालू करें
ID for login (e.g. ramesh) = लॉगिन ID (जैसे ramesh)
Password (6 or more) = पासवर्ड (6 या ज़्यादा)
Munshi — enters, cannot delete = मुंशी — लिख सकता है, हटा नहीं सकता
Malik — can do everything = मालिक — सब कर सकता है
ID must be 3 or more English letters or numbers, without spaces = ID में 3 या ज़्यादा अंग्रेज़ी अक्षर या अंक हों, बीच में जगह न हो
Password must have at least 6 letters or numbers = पासवर्ड में कम से कम 6 अक्षर या अंक हों
Wrong ID or password = ID या पासवर्ड गलत है
This ID is not written correctly = यह ID ठीक से नहीं लिखी
This login has been stopped = यह लॉगिन बंद कर दिया गया है
Too many wrong tries. Wait a few minutes and try again = बहुत बार गलत डाला। कुछ मिनट रुककर फिर कोशिश करें
This ID is already taken. Choose another = यह ID पहले से है। दूसरी चुनें
No internet. Check the connection and try again = इंटरनेट नहीं है। देखकर फिर कोशिश करें
Please log in = लॉगिन करें
Please log in again = फिर से लॉगिन करें
This login is not added to the register. Ask the Malik = यह लॉगिन रजिस्टर में नहीं जुड़ा है। मालिक से कहें
The Malik has stopped this login = मालिक ने यह लॉगिन बंद कर दिया है
Write your email above first = पहले ऊपर अपना ईमेल लिखें
If this email is registered, a reset email has been sent. = अगर यह ईमेल जुड़ा है, तो उस पर ईमेल भेज दिया गया है।
Write your ID and password = अपनी ID और पासवर्ड लिखें
Checking… = देख रहे हैं…
Login allowed again = लॉगिन फिर चालू हुआ
Login stopped = लॉगिन बंद हुआ
Log out from this phone? The register stays saved on it. = इस फ़ोन से लॉगआउट करें? रजिस्टर फ़ोन में सेव रहेगा।`);
  // messages
  add(`Check the year in the date = तारीख में साल देखें
Weight must be more than 0 = वज़न 0 से ज़्यादा होना चाहिए
Weight is too high. Write TON, not KG = वज़न बहुत ज़्यादा है। KG नहीं, टन में लिखें
MISSING: rate for this material — set it here or in Price List = इस माल का रेट नहीं है — यहाँ या रेट लिस्ट में डालें
MISSING: choose both names = दोनों नाम चुनें
Choose two different customers = दो अलग ग्राहक चुनें
Wrong name (will be removed) = गलत नाम (हट जाएगा)
Correct name (will stay) = सही नाम (रहेगा)
A customer with this name already exists = इस नाम का ग्राहक पहले से है
A customer with this name already exists. To join the two, use Merge Duplicates = इस नाम का ग्राहक पहले से है। दोनों को एक करने के लिए "दोहरे नाम जोड़ें" दबाएँ
This material already exists = यह माल पहले से है
Excel library did not load — check the internet connection and try again = Excel वाला हिस्सा नहीं खुला — इंटरनेट देखकर फिर कोशिश करें
Backup restored = बैकअप वापस आ गया
Backup file made. Check it is in Downloads, then send a copy to WhatsApp or Drive. = बैकअप फ़ाइल बन गई। Downloads में देखें, फिर एक कॉपी WhatsApp या Drive पर भेजें।
Demo data loaded = नमूना डेटा डल गया
Demo data removed = नमूना डेटा हट गया
Remove Demo Data = नमूना डेटा हटाएँ
Remove all demo data? Your own entries stay. = सारा नमूना डेटा हटाएँ? आपकी अपनी एंट्री रहेंगी।
Demo data can be added only to an empty register = नमूना डेटा सिर्फ़ खाली रजिस्टर में डल सकता है
Demo data is in this register. = इस रजिस्टर में नमूना डेटा है।
Totals are mixed with your own entries. = आपकी एंट्री के साथ हिसाब मिल गया है।
Remove it before real work. = असली काम से पहले इसे हटा दें।
Nothing to show for these days yet. = इन दिनों का अभी कुछ नहीं है।
All data deleted = सारा डेटा हट गया
Settings saved = सेटिंग सेव हुई
Prices saved = रेट सेव हुए
Saved = सेव हुआ
Delete this entry? = यह एंट्री हटाएँ?
Delete this payment? = यह भुगतान हटाएँ?
Delete this expense? = यह खर्चा हटाएँ?
Delete this driver? = यह ड्राइवर हटाएँ?
Delete this production record? = यह उत्पादन हटाएँ?
Delete ALL entries, customers, payments and expenses from this browser? Download a backup first if unsure. = इस ब्राउज़र से सारी एंट्री, ग्राहक, भुगतान और खर्चे हटाएँ? पक्का न हो तो पहले बैकअप डाउनलोड करें।
This cannot be undone. Delete everything? = यह वापस नहीं होगा। सब कुछ हटाएँ?
Start with an empty register? The damaged data will be removed from this device. = खाली रजिस्टर से शुरू करें? खराब डेटा इस फ़ोन से हट जाएगा।`);

  var MONTHS = { Jan: 'जन', Feb: 'फ़र', Mar: 'मार्च', Apr: 'अप्रैल', May: 'मई', Jun: 'जून', Jul: 'जुलाई', Aug: 'अग', Sep: 'सित', Oct: 'अक्टू', Nov: 'नव', Dec: 'दिस' };
  var DAYS = { Sun: 'रवि', Mon: 'सोम', Tue: 'मंगल', Wed: 'बुध', Thu: 'गुरु', Fri: 'शुक्र', Sat: 'शनि' };

  // sentences with a name or number inside; $1, $2… are put back as they are, {1} is itself translated
  var RULES = [
    [/^(\d{1,2}) ([A-Z][a-z]{2})( \d{4})?(?:, ([A-Z][a-z]{2}))?$/, function (m) { return MONTHS[m[2]] ? m[1] + ' ' + MONTHS[m[2]] + (m[3] || '') + (m[4] ? ', ' + (DAYS[m[4]] || m[4]) : '') : m[0]; }],
    [/^Register (\d+ [A-Z][a-z]{2}) \(night\)$/, 'रजिस्टर {1} (रात)'],
    [/^Register (\d+ [A-Z][a-z]{2})$/, 'रजिस्टर {1}'],
    [/^Register of (.+)$/, '$1 का रजिस्टर'],
    [/^Goes in the register of (\S+) \(night shift\)$/, '$1 के रजिस्टर में जाएगी (रात की शिफ्ट)'],
    [/^Daily Snapshot — (.+)$/, 'दिन का हाल — {1}'],
    [/^Daily Sale Register — (.+)$/, 'बिक्री रजिस्टर — {1}'],
    [/^No entries for (.+)\.$/, '{1} की कोई एंट्री नहीं।'],
    [/^Ledger — (.+)$/, 'खाता — $1'],
    [/^Payment — (.+?)( · .*)?$/, 'जमा — {1}$2'],
    [/^Sales Report · (.+)$/, function (m) { return 'बिक्री रिपोर्ट · ' + m[1].replace(' to ', ' से '); }],
    [/^and (\d+) more in the same save$/, 'और $1 इसी के साथ'],
    [/^(\d+) trips?$/, '$1 ट्रिप'],
    [/^(₹ [\d.,]+) advance$/, '$1 एडवांस'],
    [/^Advance with us (.+)$/, 'हमारे पास एडवांस $1'],
    [/^Bill (₹ \S+) · Paid now (₹ \S+)$/, 'बिल $1 · तुरंत $2'],
    [/^Net (₹ .+)$/, 'कुल बचा $1'],
    [/^Auto \((Day|Night)\)$/, 'अपने आप ({1})'],
    [/^(\d\d:\d\d) (Day|Night)$/, '$1 {2}'],
    [/^Token (\S+)$/, 'टोकन $1'],
    [/^Rate not set$/, 'रेट नहीं डला'],
    [/^Rate (₹ .+)$/, 'रेट $1'],
    [/^No date$/, 'तारीख नहीं'],
    [/^TON × rate = (₹ \S+) — clear this box to use it$/, 'टन × रेट = $1 — यही रखना हो तो खाना खाली करें'],
    [/^Bill sale: TON × rate = (₹ \S+) \(used if left blank\)$/, 'बिल: टन × रेट = $1 (खाली छोड़ें तो यही लगेगा)'],
    [/^Bill sale: TON × rate = (₹ \S+)$/, 'बिल: टन × रेट = $1'],
    [/^Leave blank to use TON × rate = (₹ \S+)$/, 'खाली छोड़ें तो टन × रेट = $1 लगेगा'],
    [/^Unfinished entry brought back, typed (.+)$/, 'अधूरी एंट्री वापस आ गई, लिखी थी {1}'],
    [/^(.+) · (.+) TON · (\S+)( · .+ \(paid\))?$/, function (m) { return m[1] + ' · ' + m[2] + ' टन · ' + m[3] + (m[4] ? ' · ' + t(m[4].slice(3, -7)) + ' (पैसा मिला)' : ''); }],
    [/^(Production|Sales|Inward|Outward) (\d+ [A-Z][a-z]{2}): (.+)$/, '{1} {2}: $3'],
    [/^(\d+ [A-Z][a-z]{2}): (.+)$/, '{1}: $2'],
    [/^(Production|Inward) vs (Sales|Outward)$/, '{1} और {2}'],
    [/^Rate for (.+)$/, '$1 का रेट'],
    [/^Opening stock for (.+)$/, '$1 का शुरू का स्टॉक'],
    [/^([\d.,]+) TON$/, '$1 टन'],
    // challan and WhatsApp
    [/^Goes to (.+) \((\+\d+)\)\.$/, '$1 ($2) को जाएगा।'],
    [/^The number saved for (.+) \((.*)\) is not a correct mobile number\. WhatsApp will ask whom to send it to\.$/, '$1 का सेव नंबर ($2) सही मोबाइल नंबर नहीं है। WhatsApp पूछेगा कि किसे भेजना है।'],
    [/^No number is saved for (.+)\. WhatsApp will ask whom to send it to\.$/, '$1 का नंबर सेव नहीं है। WhatsApp पूछेगा कि किसे भेजना है।'],
    // backup
    [/^Last backup: (.+?)(?: · (.+))?$/, function (m) { var n = parseInt(m[2], 10); return 'आखिरी बैकअप: ' + m[1] + (!m[2] ? '' : n ? ' · उसके बाद ' + n + ' नई एंट्री' : /^changes/.test(m[2]) ? ' · उसके बाद बदलाव हुए' : ' · उसके बाद कुछ नया नहीं'); }],
    [/^Last backup was (\d+) days? ago\.$/, 'आखिरी बैकअप $1 दिन पहले लिया था।'],
    [/^(\d+) entr(?:y is|ies are) only on this device\.$/, '$1 एंट्री सिर्फ़ इसी फ़ोन/ब्राउज़र में हैं।'],
    [/^Storage used: (.+) of (.+)$/, 'जगह इस्तेमाल: $2 में से $1'],
    [/^Storage is (\d+)% full\.$/, 'जगह $1% भर गई है।'],
    [/^Replace all data in this browser with the backup \((\d+) entries\)\?$/, 'इस ब्राउज़र का सारा डेटा हटाकर बैकअप ($1 एंट्री) डालें?'],
    [/^Could not read the file: (.+)$/, 'फ़ाइल पढ़ी नहीं जा सकी: $1'],
    [/^Downloaded (.+)$/, 'डाउनलोड हुआ: $1'],
    [/^Imported (\d+) entries(?: \((\d+) duplicates skipped\))?(?: — (\d+) bill sales have no rate yet; set rates in Price List)?$/, function (m) { return m[1] + ' एंट्री आ गईं' + (m[2] ? ' (' + m[2] + ' दोहरी छोड़ दीं)' : '') + (m[3] ? ' — ' + m[3] + ' बिल वाली एंट्री में रेट नहीं है; रेट लिस्ट में डालें' : ''); }],
    [/^Prices saved — (\d+) unpriced bill sales updated$/, 'रेट सेव हुए — बिना रेट वाली $1 बिल एंट्री ठीक हुईं'],
    // saving and mistakes
    [/^Entry (saved|updated) — (.+), ([\d.,]+) TON, (₹ [\d.,]*\d)(?:\. New customer added: (.+))?$/, function (m) { return (m[1] === 'saved' ? 'एंट्री सेव हुई — ' : 'एंट्री बदल गई — ') + m[2] + ', ' + m[3] + ' टन, ' + m[4] + (m[5] ? '। नया ग्राहक जुड़ा: ' + m[5] : ''); }],
    [/^Payment of (₹ .+) received from (.+)$/, '$2 से $1 जमा हुए'],
    [/^(.+) can now log in with ID (.+)$/, '$1 अब ID $2 से लॉगिन कर सकते हैं'],
    [/^MISSING: (.+)$/, 'यह भरना बाकी है: {1}'],
    [/^NOT SAVED — "(.*)" is not a correct number$/, 'सेव नहीं हुआ — "$1" सही अंक नहीं है'],
    [/^"(.*)" is not a correct number$/, '"$1" सही अंक नहीं है'],
    [/^(\w+) is not a correct number\. Write it like 28\.5$/, '{1} में सही अंक नहीं है। ऐसे लिखें: 28.5'],
    [/^CHECK: this looks like (.+), which already exists\. If it is a different customer, press Save again\.$/, function (m) { return 'देखें: ' + names(m[1]) + ' पहले से है, नाम मिलता-जुलता है। ग्राहक अलग है तो फिर "सेव करें" दबाएँ।'; }],
    [/^CHECK: (.+) is a new name\. Is it the same as (.+)\? If it is a new customer, press Save again\.$/, function (m) { return 'देखें: ' + m[1] + ' नया नाम है। क्या यह ' + names(m[2]) + ' ही है? नया ग्राहक है तो फिर "सेव करें" दबाएँ।'; }],
    [/^CHECK: (.+) To save it as written, press Save anyway\.$/, function (m) { return 'देखें: ' + warnings(m[1]) + ' ऐसे ही सेव करना हो तो "फिर भी सेव करें" दबाएँ।'; }],
    [/^Use (.+)$/, '$1 लें'],
    [/^This cannot be undone\. Press Merge again to remove (.+)\.$/, 'यह वापस नहीं होगा। $1 को हटाने के लिए फिर "जोड़ें" दबाएँ।'],
    [/^(.+) merged into (.+)$/, '$1 अब $2 में जुड़ गया'],
    [/^After merge → (.+): (\d+) trips, balance$/, 'जोड़ने के बाद → $1: $2 ट्रिप, बाकी'],
    [/^(.+): (\d+) trips, balance$/, '$1: $2 ट्रिप, बाकी'],
    [/^(.+) has sales entries and cannot be removed$/, '$1 की एंट्री हैं, इसलिए हट नहीं सकता'],
    [/^Remove (.+)\?$/, '$1 को हटाएँ?'],
    [/^Stop the login of (.+)\?$/, '$1 का लॉगिन बंद करें?'],
    [/^The server refused: (.+)$/, 'सर्वर ने मना किया: $1'],
    // a unit or star after a known word
    [/^· (.+)$/, '· {1}'],
    [/^(.+) \*$/, '{1} *'],
    [/^(.+) \(₹\)$/, '{1} (₹)'],
    [/^(.+) \(TON\)$/, '{1} (टन)']
  ];
  // several of these can stand in one message
  var WARNINGS = [
    [/Date is in the future \((.+?)\)\./, 'तारीख आगे की है ($1)।'],
    [/Date is more than a month old \((.+?)\)\./, 'तारीख एक महीने से ज़्यादा पुरानी है ($1)।'],
    [/Weight ([\d.,]+) TON, but most vehicles are around ([\d.,]*\d)\./, 'वज़न $1 टन है, जबकि ज़्यादातर गाड़ियाँ $2 के आसपास हैं।'],
    [/Weight ([\d.,]+) TON is very high\./, 'वज़न $1 टन बहुत ज़्यादा है।'],
    [/Amount is ₹ 0\./, 'रकम ₹ 0 है।'],
    [/Amount is still the old (₹ [\d.,]*\d), but TON × rate is now (₹ [\d.,]*\d)\./, 'रकम अभी पुरानी $1 है, पर टन × रेट अब $2 है।'],
    [/Amount is (₹ [\d.,]*\d), but TON × rate is (₹ [\d.,]*\d)\./, 'रकम $1 है, पर टन × रेट $2 है।'],
    [/Token (\S+) is already used by (.+?) in this register\./, 'टोकन $1 इस रजिस्टर में गाड़ी $2 को दिया जा चुका है।'],
    [/Token (\S+) is far ahead of the next number, (\d+)\./, 'टोकन $1 अगले नंबर $2 से बहुत आगे है।']
  ];
  function names(list) { return list.split(' or ').join(' या '); }
  function warnings(s) {
    var last = /(^|[.?] )([^.?]+) is a new name\. Is it the same as (.+)\?$/;
    s = s.replace(last, function (all, before, name, like) { return before + name + ' नया नाम है। क्या यह ' + names(like) + ' ही है?'; });
    WARNINGS.forEach(function (w) { s = s.replace(w[0], w[1]); });
    return s;
  }

  // English text in, Hindi out; anything not known (names, numbers, notes) comes back unchanged.
  function t(s) {
    if (Object.prototype.hasOwnProperty.call(WORDS, s) && WORDS[s]) return WORDS[s];
    if (!/[a-z]|TON/.test(s)) return s;
    for (var i = 0; i < RULES.length; i++) {
      var m = RULES[i][0].exec(s), to = RULES[i][1];
      if (m) return typeof to === 'function' ? to(m) : to.replace(/\$(\d)|\{(\d)\}/g, function (x, plain, word) { return plain ? m[plain] || '' : t(m[word] || ''); });
    }
    return s;
  }
  // The line under "More details" joins several parts with dots.
  function line(s) {
    var out = t(s);
    return out === s && s.indexOf(' · ') > 0 && /^\d+ [A-Z][a-z]{2} · |^No date · /.test(s) ? s.split(' · ').map(t).join(' · ') : out;
  }
  function translate(s) { var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s); return m[2] ? m[1] + line(m[2]) + m[3] : s; }

  var ATTRS = ['placeholder', 'aria-label', 'title', 'data-label'], SKIP = 'script,style,.challan,[data-keep]';
  function node(n) {
    if (n.nodeType === 3) {
      if (n.parentElement && n.parentElement.closest(SKIP)) return;
      var to = translate(n.data); if (to !== n.data) n.data = to;
    } else if (n.nodeType === 1) {
      if (n.closest(SKIP)) return;
      attrs(n); n.querySelectorAll('[placeholder],[aria-label],[title],[data-label]').forEach(function (e) { if (!e.closest(SKIP)) attrs(e); });
      var walk = document.createTreeWalker(n, 4), all = [];
      while (walk.nextNode()) all.push(walk.currentNode);
      all.forEach(node);
    }
  }
  function attrs(e) { ATTRS.forEach(function (a) { var v = e.getAttribute(a); if (v) { var to = translate(v); if (to !== v) e.setAttribute(a, to); } }); }

  var watcher = new MutationObserver(function (list) {
    list.forEach(function (c) {
      if (c.type === 'childList') c.addedNodes.forEach(function (n) { if (n.isConnected) node(n); });
      else if (c.type === 'characterData') node(c.target);
      else if (!c.target.closest(SKIP)) attrs(c.target);
    });
  });
  function start() {
    document.documentElement.lang = lang;
    watcher.disconnect();
    if (lang === 'hi') watcher.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  start();

  window.USCLang = {
    get: function () { return lang; },
    // the caller draws the screen again afterwards
    set: function (to) { lang = to === 'hi' ? 'hi' : 'en'; try { localStorage.setItem(KEY, lang); } catch (e) { /* until the app closes */ } start(); },
    text: function (s) { return lang === 'hi' ? translate(s) : s; }
  };
})();
