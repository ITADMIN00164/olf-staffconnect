/**
 * OLF StaffConnect - Team Performance Module
 * Flowchart Hierarchy & Full-Featured Multi-Tab Editor
 * Dynamically connected in 100% read-only mode to Employees collection
 */
(function () {
  "use strict";

  const STORAGE_KEY = "olf_team_performance_custom_data_v5";

  // Pre-cached live staff snapshot (112 active Program Implementation staff)
  const CACHED_PROGRAM_STAFF = [
  {
    "id": "OLF-23-010",
    "Dept": "Program Implementation COO",
    "State": "Maharashtra",
    "Name": "Vishvajit G Pawar",
    "Designation": "COO",
    "Block": "102001- MANSOORCHAK; 102002- BACHHWARA; 102003- CHERIYA BARIYARPUR; 102004- KHODAWANDPUR; 102005- SAHEBPUR KAMAL; 102006- MATIHANI; 102007- BIRPUR; 102008- BARAUNI; 102010- BEGUSARAI; 102011- BAKHRI; 102012- TEGHRA; 102013- DANDARI; 102014- SHAMHO AKHA KURHA; 102015- CHHAURAHI; 102016- BALIA; 102017- NAOKOTHI; 102018- BHAGWANPUR; 102019- GARHPURA; 220301-BAGICHA; 220304-DULDULA; 220305-FARSABAHAR; 220307-JASHPUR; 220308-KANSABEL; 220310-KUNKURI; 220312-MANORA; 220313-PATHALGAON; 220403- DHARAMJAIGARH; 220406- GHARGHODA; 220409- KHARSIA; 220411- LAILUNGA; 220414- PUSSORE; 220415- RAIGARH; 220417- TAMNAR; 220601-AKALTARA; 220602-BALODA; 220604-BAMHNINDIH; 220617-NAWAGARH; 220619-PAMGARH; 220801-BODLA; 220807-KAWARDHA; 220812-SAHASPUR LOHARA; 220813-PANDARIYA; 220904-CHURIA; 220905-DONGARGAON; 220906-DONGARGARH; 220911-RAJNANDGAON; 221006-DHAMDHA; 221007-DURG; 221011-PATAN; 221104-DHARSHIWA; 221106-ABHANPUR; 221108-TILDA; 221122-ARANG; 221303-KURUD; 221313-NAGRI; 221327-MAGARLOD; 221330-DHAMTARI; 221504-DARBHA; 221517-BASTAR; 221523-TOKAPAL; 221524-LOHANDIGUDA; 221529-BAKAWAND; 221530-BASTANAR; 221533-JAGDALPUR; 221608-GEEDAM; 221615-KATEKALYAN; 221619-KUAKONDA; 221622-DANTEWADA; 222102-SUKMA; 222134-KONTA; 222135-CHHINDGARH; 222505-CHHURA; 222514-DEOBHOG; 222519-GARIABAND; 222523-FINGESHWAR; 222526-MAINPUR; 234401-SEONI; 234402-BARGHAT; 234403-KEOLARI; 234404-KURAI; 234405-CHHAPARA; 234406-LAKHNADON; 234407-GHANSORE; 234408-DHANORA; 234501-BALAGHAT; 234502-KIRNAPUR; 234503-KATANGI; 234504-KHAIRLANJI; 234505-PARASWADA; 234506-LAL BURRA; 234507-WARA SEONI; 234508-LANJI; 234509-BAIHAR; 234510-BIRSA; 270101 - NANDURBAR; 270102 - NAVAPUR; 270103 - SHAHADA; 270104 - TALODA; 270105 - AKKALKUWA; 270106 - DHADGAON; 270301-AMALNER; 270302-BHADGAON; 270303-BHUSAWAL; 270304-BODWAD; 270305-CHALISGAON; 270306-CHOPDA; 270307-DHARANGAON; 270308-ERANDOL; 270309-JALGAON; 270310-JAMNER; 270311-MUKTAINAGAR; 270312-PACHORA; 270313-PAROLA; 270314-RAWER; 270315-YAWAL; 270401-BULDANA; 270402-CHIKHALI; 270403-KHAMGAON; 270404-DEULGAON RAJA; 270405-MOTALA; 270406-LOANR; 270407-MALAKAPUR; 270408-MEHAKAR; 270409-JALGAON JAMOD; 270410-NANDURA; 270411-SANGRAMPUR; 270412-SHEGAON; 270413-SINDKHED RAJA; 27060-KARANJA LAD; 27060-MALEGAON; 27060-MANGRULPIR; 27060-RISOD; 27060-WASHIM; 270604-MANORA; 270701 - ACHALPUR; 270702 - AMRAVATI; 270703 - ANJANGAON SURJI; 270704 - BHATKULI; 270705 - CHANDUR BZ; 270706 - CHIKHALDARA; 270707 - CHANDUR RLY; 270708 - DARYAPUR; 270709 - DHARNI; 270710 - DHAMANGAON RLY; 270711 - MORSHI; 270712 - NANDGAON KH; 270713 - TIOSA; 270714 - WARUD; 270715 - AMRAVATI MNP; 270801 - ARVI; 270802 - ASHTI; 270803 - DEOLI; 270804 - HINGANGHAT; 270805 - KARANJA; 270806 - SAMUDRAPUR; 270807 - SELOO; 270808 - WARDHA; 270901-NARKHED; 270902-KATOL; 270903-KALMESHWAR; 270904-SAONER; 270905-KAMPTEE; 270906-RAMTEK; 270907-MOUDA; 270908-PARSEONI; 270909-NAGPUR (GRAMIN); 270910-HINGNA; 270911-UMRED; 270912-KUHI; 270913-BHIWAPUR; 270915-URC 2; 271001-BHANDARA; 271002-MOHADI; 271003-TUMSAR; 271004-SAKOLI; 271005-LAKHANI; 271006-LAKHANDUR; 271007-PAUNI; 271201-GADCHIROLI; 271202-ARMORI; 271203-KURKHEDA; 271204-DHANORA; 271205-CHAMORSHI; 271206-AHERI; 271207-ETAPALLI; 271208-SIRONCHA; 271209-MULCHERA; 271210-KORCHI; 271211-BHAMRAGAD; 271212-DESAIGANJ; 271301-CHANDRAPUR; 271302-BHADRAWATI; 271303-WARORA; 271304-BALLARPUR; 271305-RAJURA; 271306-GONDPIPARI; 271307-KORPANA; 271308-MUL; 271309-SINDEWAHI; 271310-NAGBHID; 271311-BRAMHAPURI; 271312-CHIMUR; 271313-SAOLI; 271314-POMBURNA; 271315-JIWATI; 271401 - ARNI; 271402 - BABHULGAON; 271403 - DARWHA; 271404 - DIGRAS; 271405 - GHATANJI; 271406 - KALAMB; 271407 - MAHAGAON; 271408 - MAREGAON; 271409 - NER; 271410 - PANDHARKAWADA; 271411 - PUSAD; 271412 - RALEGAON; 271413 - UMARKHED; 271414 - WANI; 271415 - YAVATMAL; 271416 - ZARI; 271501 - NANDED; 271502 - ARDHAPUR; 271503 - MUDKHED; 271504 - LOHA; 271505 - KANDHAR; 271506 - MUKHED; 271507 - DEGLOOR; 271508 - BILOLI; 271509 - NAIGAON; 271510 - DHARMABAD; 271511 - BHOKAR; 271512 - UMRI; 271513 - HADGAON; 271514 - HIMAYAT NAGAR; 271515 - KINWAT; 271516 - MAHOOR; 271517 - NANDED M.C.; 271601 - HINGOLI; 271602 - SENGAON; 271603 - BASMATH; 271604 - KALAMNURI; 271605 - AUNDHA NAGNATH; 271801 - JALNA; 271802 - BADNAPUR; 271803 - AMBAD; 271804 - GHANSAWANGI; 271805 - PARTUR; 271806 - MANTHA; 271807 - BHOKARDAN; 271808 - JAFRABAD; 272001-BAGLAN; 272002-CHANDWAD; 272003-DEVLA; 272004-DINDORI; 272005-IGATPURI; 272006-KALWAN; 272007-MALEGAON; 272008-NANDGAON; 272009-NASHIK; 272010-NIPHAD; 272011-PEINT; 272012-SINNER; 272013-SURGANA; 272014-TRIMBAK; 272015-YEOLA; 272016-NASHIK URC-1; 272016-URC 1; 272018-URC 2; 272106-KALYAN DOMBIVLI-URC1; 272201-URC-1 BORIVALI; 272202-URC-2 KANDIVALI; 272203-URC-3 GOREGAON; 272204-URC-4 ANDHERI; 272205-URC-5 SANTACRUZ; 272206-URC-6 BHANDUP; 272207-URC-7 GHATKOPAR; 272208-URC-8 CHEMBUR; 272209-URC-9 KURLA; 272210-URC-10 PAREL; 272211-URC-11 DADAR; 272212-URC-12 BYCULLA; 272401 - ALIBAG; 272402 - KARJAT; 272403 - KHALAPUR; 272404 - MAHAD; 272405 - MANGAON; 272406 - MHASALA; 272407 - MURUD; 272408 - PANVEL; 272409 - PEN; 272410 - POLADPUR; 272411 - ROHA; 272412 - SUDHAGAD; 272413 - SHRIVARDHAN; 272414 - TALA; 272415 - URAN; 272501-AMBEGAON; 272502-BARAMATI; 272503-BHOR; 272504-DAUND; 272505-HAVELI; 272506-INDAPUR; 272507-JUNNAR; 272508-KHED; 272509-MAVAL; 272510-MULSHI; 272511-PURANDAR; 272512-SHIRUR; 272513-VELHE; 272514-Aundh; 272515-Yerawada; 272516-Bibwewadi; 272517-Hadpasar; 272518-Pune City; 272519-PIMPRI; 272520-AKURDI; 272601-AKOLE; 272602-JAMKHED; 272603-KOPARGAON; 272604-KARJAT; 272605-NAGAR; 272606-NEWASA; 272607-PARNER; 272608-PATHARDI; 272609-RAHURI; 272610-RAHATA; 272611-SHEVGAON; 272612-SANGAMNER; 272613-SHRIGONDA; 272614-SHRIRAMPOOR; 272615-MC AHMEDNAGAR; 272701-AMBAJOGAI; 272702-ASHTI; 272703-BEED; 272704-DHARUR; 272705-GEORAI; 272706-KAIJ; 272707-MAJALGAON; 272708-PARLI; 272709-PATODA; 272710-SHIRUR; 272711-WADWANI; 272712-URC BEED; 272801-LATUR; 272802-RENAPUR; 272803-AUSA; 272804-NILANGA; 272805-SHIRUR ANANTPAL; 272806-DEVANI; 272807-UDGIR; 272808-JALKOT; 272809-AHAMADPUR; 272810-CHAKUR; 272901-BHOOM; 272902-KALLAMB; 272903-LOHARA; 272904-OMERGA; 272905-OSMANABAD; 272906-PARANDA; 272907-TULJAPUR; 272908-WASHI; 273001-AKKALKOT; 273002-BARSHI; 273003-KARMALA; 273004-MADHA; 273005-MALSHIRAS; 273006-MANGALWEDHA; 273007-MOHOL; 273008-PANDHARPUR; 273009-SANGOLA; 273010-SOLAPUR NORTH; 273011-SOLAPUR SOUTH; 273101-JAOLI; 273102-KARAD; 273103-KOREGAON; 273104-KHATAV; 273105-KHANDALA; 273106-MAHABALESHWAR; 273107-MAN; 273108-PATAN; 273109-PHALTAN; 273110-SATARA; 273111-WAI; 273201-CHIPLUN; 273202-DAPOLI; 273203-GUHAGAR; 273204-KHED; 273205-LANJA; 273206-MANDANGAD; 273207-RAJAPUR; 273208-RATNAGIRI; 273209-SANGMESHWAR; 273401-SHAHUWADI; 273402-PANHALA; 273403-HATKALANGLE; 273404-SHIROL; 273405-KARVEER; 273406-GAGANBAWADA; 273407-RADHANAGARI; 273408-KAGAL; 273409-BHUDARGAD; 273410-AAJARA; 273411-GADHINGLAJ; 273412-CHANDGAD; 273510-SANGLIMNC; 273603 - DAHANU; 273604-JAWAHAR; 273608 - MOKHADA; 273611 - PALGHAR; 273613 - TALASARI; 273617 - VASAI; 273618 - VIKRAMGAD; 273619 - WADA; AHERI - Project 1; Ambernath; BHAMRAGAD - Project 2; BHANDARA - Project 3; Bhiwandi; CHANDRAPUR - Project 4; CHIMUR - Project 5; DEORI - Project 6; GADCHIROLI - Project 7; JALGAON M. CORP.; Kalyan; Murbad; NAGPUR - Project 8; Shahapur; URC - 3; URC - 4; URC - 5; WARDHA - Project 9",
    "District": "Ahilyanagar; Amravati; Amravati - MC; Balaghat; Bastar; Begusarai; Bhandara; Bid; Buldhana; Chandrapur; Dantewada; Dhamtari; Dharashiv; Durg; Gadchiroli; Gariaband; Hingoli; Jalgaon; Jalna; Janjgir - Champa; Jashpur; Kabirdham; Kolhapur; Latur; Mumbai Suburban; Nagpur; Nagpur - ATC; Nagpur - MC; Nanded; Nandurbar; Nashik; Nashik - MC; Palghar; Pimpri Chinchwad - MC; Pune; Pune - MC; Raigarh; Raigarh MH; Raipur; Rajnandgaon; Ratnagiri; Sangli - MC; Satara; Seoni; Solapur; Sukma; Thane - KDMC; Thane-ZP; Wardha; Washim; Yavatmal",
    "Location": "Pune HO",
    "Email": "vishvajit@openlinksfoundation.org",
    "Reporting manager": "sanjay@openlinksfoundation.org",
    "Mobile": "8378857788"
  },
  {
    "id": "OLF-23-012",
    "Location": "Pune",
    "Block": "272502-BARAMATI; 272503-BHOR; 272504-DAUND; 272505-HAVELI; 272506-INDAPUR; 272511-PURANDAR; 272513-VELHE; 272514-Aundh; 272515-Yerawada; 272516-Bibwewadi; 272517-Hadpasar; 272518-Pune City; 272519-PIMPRI; 272520-AKURDI",
    "State": "Maharashtra",
    "District": "Pimpri Chinchwad - MC; Pune; Pune - MC",
    "Division": "Pune",
    "Email": "bhairavnath.olf@gmail.com",
    "Mobile": "8793673807",
    "Dept": "Program Implementation",
    "Reporting manager": "rahul@openlinksfoundation.org",
    "Name": "Bhairavnath H Gaikwad",
    "Designation": "Sr. Project Officer"
  },
  {
    "id": "OLF-23-016",
    "Mobile": "9823788290",
    "Email": "vishal@openlinksfoundation.org",
    "Location": "Nagpur",
    "Division": "Nagpur",
    "District": "Balaghat; Bhandara; Gadchiroli; Nagpur; Nagpur - ATC; Nagpur - MC; Seoni",
    "Designation": "Sr. Program Manager",
    "Status": "Active",
    "Reporting manager": "Vishvajit@openlinksfoundation.org",
    "Block": "234401-SEONI; 234402-BARGHAT; 234403-KEOLARI; 234404-KURAI; 234405-CHHAPARA; 234406-LAKHNADON; 234407-GHANSORE; 234408-DHANORA; 234501-BALAGHAT; 234502-KIRNAPUR; 234503-KATANGI; 234504-KHAIRLANJI; 234505-PARASWADA; 234506-LAL BURRA; 234507-WARA SEONI; 234508-LANJI; 234509-BAIHAR; 234510-BIRSA; 270901-NARKHED; 270902-KATOL; 270903-KALMESHWAR; 270904-SAONER; 270905-KAMPTEE; 270906-RAMTEK; 270907-MOUDA; 270908-PARSEONI; 270909-NAGPUR (GRAMIN); 270910-HINGNA; 270911-UMRED; 270912-KUHI; 270913-BHIWAPUR; 270915-URC 2; 271001-BHANDARA; 271002-MOHADI; 271003-TUMSAR; 271004-SAKOLI; 271005-LAKHANI; 271006-LAKHANDUR; 271007-PAUNI; 271201-GADCHIROLI; 271202-ARMORI; 271203-KURKHEDA; 271204-DHANORA; 271205-CHAMORSHI; 271206-AHERI; 271207-ETAPALLI; 271208-SIRONCHA; 271209-MULCHERA; 271210-KORCHI; 271211-BHAMRAGAD; 271212-DESAIGANJ; AHERI - Project 1; BHAMRAGAD - Project 2; BHANDARA - Project 3; CHANDRAPUR - Project 4; CHIMUR - Project 5; DEORI - Project 6; GADCHIROLI - Project 7; NAGPUR - Project 8; URC - 3; URC - 4; URC - 5; WARDHA - Project 9",
    "State": "Maharashtra",
    "Dept": "Program Implementation Div",
    "Name": "Vishal J Dahat"
  },
  {
    "id": "OLF-23-024",
    "Dept": "Program Implementation",
    "Name": "Ganesh C Shende",
    "Location": "Gadchiroli",
    "Mobile": "9673887745",
    "Division": "Nagpur",
    "District": "Gadchiroli",
    "Email": "ganesh.olf@gmail.com",
    "Reporting manager": "vishal@openlinksfoundation.org",
    "State": "Maharashtra",
    "Designation": "Sr. Project Officer",
    "Block": "271201-GADCHIROLI; 271202-ARMORI; 271203-KURKHEDA; 271204-DHANORA; 271205-CHAMORSHI; 271210-KORCHI; 271212-DESAIGANJ"
  },
  {
    "id": "OLF-23-025",
    "Name": "Sachin P Sasane",
    "Designation": "Sr. Project Officer",
    "Dept": "Program Implementation",
    "State": "Maharashtra",
    "Block": "270303-BHUSAWAL; 270304-BODWAD; 270305-CHALISGAON; 270306-CHOPDA; 270307-DHARANGAON; 270311-MUKTAINAGAR; 270314-RAWER",
    "District": "Jalgaon",
    "Division": "Nashik",
    "Location": "Jalgaon",
    "Email": "sachinsasane.olf@gmail.com",
    "Reporting manager": "mohan@openlinksfoundation.org",
    "Mobile": "8237960787"
  },
  {
    "id": "OLF-24-035",
    "State": "Maharashtra",
    "District": "Nagpur - ATC; Nagpur - MC",
    "Division": "Nagpur",
    "Location": "Nagpur",
    "Reporting manager": "vishal@openlinksfoundation.org",
    "Dept": "Program Implementation",
    "Designation": "Sr. Project Officer",
    "Name": "Nikhil H Gajbhiye",
    "Block": "AHERI - Project 1; BHAMRAGAD - Project 2; BHANDARA - Project 3; CHANDRAPUR - Project 4; CHIMUR - Project 5; DEORI - Project 6; GADCHIROLI - Project 7; NAGPUR - Project 8; URC - 3; URC - 4; URC - 5; WARDHA - Project 9",
    "Mobile": "7218020688",
    "Email": "nikhilgajbhiye.olf@gmail.com"
  },
  {
    "id": "OLF-24-037",
    "District": "Gadchiroli",
    "Dept": "Program Implementation",
    "Division": "Nagpur",
    "State": "Maharashtra",
    "Name": "Chandan P Rapartiwar",
    "Block": "271206-AHERI; 271207-ETAPALLI; 271208-SIRONCHA; 271209-MULCHERA; 271211-BHAMRAGAD",
    "Location": "Gadchiroli",
    "Mobile": "7972863037",
    "Reporting manager": "vishal@openlinksfoundation.org",
    "Designation": "Project Officer",
    "Email": "chandanprabhakar.olf@gmail.com"
  },
  {
    "id": "OLF-24-038",
    "Email": "raghunath@openlinksfoundation.org",
    "Mobile": "9022841684",
    "Division": "Amravati",
    "Block": "27060-KARANJA LAD; 27060-MALEGAON; 27060-MANGRULPIR; 27060-RISOD; 27060-WASHIM; 270604-MANORA; 270701 - ACHALPUR; 270702 - AMRAVATI; 270703 - ANJANGAON SURJI; 270704 - BHATKULI; 270705 - CHANDUR BZ; 270706 - CHIKHALDARA; 270707 - CHANDUR RLY; 270708 - DARYAPUR; 270709 - DHARNI; 270710 - DHAMANGAON RLY; 270711 - MORSHI; 270712 - NANDGAON KH; 270713 - TIOSA; 270714 - WARUD; 270715 - AMRAVATI MNP; 271401 - ARNI; 271402 - BABHULGAON; 271403 - DARWHA; 271404 - DIGRAS; 271405 - GHATANJI; 271406 - KALAMB; 271407 - MAHAGAON; 271408 - MAREGAON; 271409 - NER; 271410 - PANDHARKAWADA; 271411 - PUSAD; 271412 - RALEGAON; 271413 - UMARKHED; 271414 - WANI; 271415 - YAVATMAL; 271416 - ZARI",
    "Name": "Raghunath R Wankhade",
    "District": "Amravati; Amravati - MC; Washim; Yavatmal",
    "Status": "Active",
    "Reporting manager": "amol.k@openlinksfoundation.org",
    "Dept": "Program Implementation PM",
    "Designation": "Program Manager",
    "State": "Maharashtra",
    "Location": "Washim"
  },
  {
    "id": "OLF-24-040",
    "Division": "Amravati",
    "District": "Amravati; Amravati - MC",
    "Designation": "Sr. Project Officer",
    "Dept": "Program Implementation",
    "Name": "Sagar G Gajbhiye",
    "Email": "sagargajbhiye1.olf@gmail.com",
    "Location": "Amravati",
    "State": "Maharashtra",
    "Mobile": "8668896822",
    "Reporting manager": "raghunath@openlinksfoundation.org",
    "Block": "270702 - AMRAVATI; 270704 - BHATKULI; 270708 - DARYAPUR; 270712 - NANDGAON KH; 270715 - AMRAVATI MNP"
  },
  {
    "id": "OLF-24-046",
    "Dept": "Program Implementation Div",
    "State": "Chhattisgarh",
    "Name": "Jeetendra Singh",
    "Location": "Raipur",
    "District": "Bastar; Dantewada; Dhamtari; Durg; Gariaband; Janjgir - Champa; Jashpur; Kabirdham; Raigarh; Raipur; Rajnandgaon; Sukma",
    "Reporting manager": "Vishvajit@openlinksfoundation.org",
    "Block": "220301-BAGICHA; 220304-DULDULA; 220305-FARSABAHAR; 220307-JASHPUR; 220308-KANSABEL; 220310-KUNKURI; 220312-MANORA; 220313-PATHALGAON; 220403- DHARAMJAIGARH; 220406- GHARGHODA; 220409- KHARSIA; 220411- LAILUNGA; 220414- PUSSORE; 220415- RAIGARH; 220417- TAMNAR; 220601-AKALTARA; 220602-BALODA; 220604-BAMHNINDIH; 220617-NAWAGARH; 220619-PAMGARH; 220801-BODLA; 220807-KAWARDHA; 220812-SAHASPUR LOHARA; 220813-PANDARIYA; 220904-CHURIA; 220905-DONGARGAON; 220906-DONGARGARH; 220911-RAJNANDGAON; 221006-DHAMDHA; 221007-DURG; 221011-PATAN; 221104-DHARSHIWA; 221106-ABHANPUR; 221108-TILDA; 221122-ARANG; 221303-KURUD; 221313-NAGRI; 221327-MAGARLOD; 221330-DHAMTARI; 221504-DARBHA; 221517-BASTAR; 221523-TOKAPAL; 221524-LOHANDIGUDA; 221529-BAKAWAND; 221530-BASTANAR; 221533-JAGDALPUR; 221608-GEEDAM; 221615-KATEKALYAN; 221619-KUAKONDA; 221622-DANTEWADA; 222102-SUKMA; 222134-KONTA; 222135-CHHINDGARH; 222505-CHHURA; 222514-DEOBHOG; 222519-GARIABAND; 222523-FINGESHWAR; 222526-MAINPUR",
    "Division": "Raipur",
    "Designation": "Division Manager",
    "Mobile": "9329961948",
    "Email": "jeetendra@openlinksfoundation.org"
  },
  {
    "id": "OLF-24-049",
    "Designation": "Sr. Project Officer",
    "Email": "rakeshm.olf@gmail.com",
    "Reporting manager": "raghunath@openlinksfoundation.org",
    "Mobile": "9049884369",
    "Location": "Yavatmal",
    "Block": "271402 - BABHULGAON; 271403 - DARWHA; 271405 - GHATANJI; 271406 - KALAMB; 271409 - NER; 271415 - YAVATMAL",
    "State": "Maharashtra",
    "Name": "Rakesh G Mahajan",
    "Dept": "Program Implementation",
    "Division": "Amravati",
    "District": "Yavatmal"
  },
  {
    "id": "OLF-24-050",
    "Name": "Somnath Sahu",
    "Dept": "Program Implementation PM",
    "State": "Chhattisgarh",
    "Block": "220301-BAGICHA; 220304-DULDULA; 220305-FARSABAHAR; 220307-JASHPUR; 220308-KANSABEL; 220310-KUNKURI; 220312-MANORA; 220313-PATHALGAON",
    "District": "Jashpur",
    "Designation": "Associate Program Manager",
    "Reporting manager": "azharuddin@openlinksfoundation.org",
    "Division": "Surguja",
    "Email": "somnath.olf@gmail.com",
    "Location": "Jashpur",
    "Mobile": "6264251168"
  },
  {
    "id": "OLF-24-052",
    "Mobile": "8600499883",
    "Dept": "Program Implementation",
    "Name": "Najir R Shaikh",
    "Email": "najirs.olf@gmail.com",
    "State": "Maharashtra",
    "Location": "Buldhana",
    "Reporting manager": "mohan@openlinksfoundation.org",
    "Division": "Amravati",
    "District": "Buldhana",
    "Designation": "Sr. Project Officer",
    "Block": "270403-KHAMGAON; 270405-MOTALA; 270407-MALAKAPUR; 270409-JALGAON JAMOD; 270410-NANDURA; 270411-SANGRAMPUR; 270412-SHEGAON"
  },
  {
    "id": "OLF-24-053",
    "Name": "Neelam Ahirwar",
    "Reporting manager": "abhijeet@openlinksfoundation.org",
    "District": "Balaghat",
    "Dept": "Program Implementation",
    "State": "Madhya Pradesh",
    "Division": "Jabalpur",
    "Block": "234501-BALAGHAT; 234502-KIRNAPUR; 234503-KATANGI; 234507-WARA SEONI",
    "Location": "Balaghat",
    "Status": "Active",
    "Email": "neelama.olf@gmail.com",
    "Designation": "Sr. Project Officer",
    "Mobile": "9685992415"
  },
  {
    "id": "OLF-24-054",
    "Designation": "Sr. Project Officer",
    "Block": "",
    "State": "Maharashtra",
    "Location": "Bhandara",
    "Email": "prachi.olf@gmail.com",
    "Mobile": "7083786494",
    "Dept": "Program Implementation",
    "District": "Bhandara",
    "Name": "Prachi R Tumsare",
    "Reporting manager": "vishal@openlinksfoundation.org",
    "Division": "Nagpur"
  },
  {
    "id": "OLF-24-057",
    "Block": "271301-CHANDRAPUR; 271302-BHADRAWATI; 271303-WARORA; 271304-BALLARPUR; 271305-RAJURA; 271306-GONDPIPARI; 271307-KORPANA; 271315-JIWATI",
    "Location": "Chandrapur",
    "Designation": "Associate Program Manager",
    "District": "Chandrapur; Wardha",
    "Division": "Nagpur",
    "State": "Maharashtra",
    "Email": "nitesh.olf@gmail.com",
    "Mobile": "9923456609",
    "Reporting manager": "vishal@openlinksfoundation.org",
    "Name": "Nitesh M Malekar",
    "Dept": "Program Implementation PM"
  },
  {
    "id": "OLF-24-061",
    "Email": "bhupendrakumar.olf@gmail.com",
    "District": "Janjgir - Champa",
    "Mobile": "9669495204",
    "Division": "Bilaspur",
    "Reporting manager": "azharuddin@openlinksfoundation.org",
    "Block": "",
    "Dept": "Program Implementation",
    "State": "Chhattisgarh",
    "Location": "Janjgir Champa",
    "Name": "Bhupendra Kumar",
    "Designation": "Sr. Project Officer"
  },
  {
    "id": "OLF-24-063",
    "Location": "Janjgir Champa",
    "Designation": "Sr. Program Manager",
    "State": "Chhattisgarh",
    "Name": "Azharuddin Sheikh",
    "District": "Jashpur; Sakti; Janjgir - Champa; Raigarh",
    "Block": "220403- DHARAMJAIGARH; 220406- GHARGHODA; 220409- KHARSIA; 220411- LAILUNGA; 220414- PUSSORE; 220415- RAIGARH; 220417- TAMNAR; 220601-AKALTARA; 220602-BALODA; 220604-BAMHNINDIH; 220617-NAWAGARH; 220619-PAMGARH; 221504-DARBHA; 221517-BASTAR; 221523-TOKAPAL; 221524-LOHANDIGUDA; 221529-BAKAWAND; 221530-BASTANAR; 221533-JAGDALPUR; 221608-GEEDAM; 221615-KATEKALYAN; 221619-KUAKONDA; 221622-DANTEWADA",
    "Status": "Active",
    "Division": "Bilaspur",
    "Dept": "Program Implementation PM",
    "Reporting manager": "jeetendra@openlinksfoundation.org",
    "Email": "azharuddin@openlinksfoundation.org",
    "Mobile": "9111777200"
  },
  {
    "id": "OLF-24-070",
    "Dept": "Program Implementation PM",
    "State": "Chhattisgarh",
    "Name": "Shubham Patel",
    "Designation": "Sr. Project Officer",
    "Block": "221303-KURUD; 221313-NAGRI; 221327-MAGARLOD; 221330-DHAMTARI; 222505-CHHURA; 222514-DEOBHOG; 222519-GARIABAND; 222523-FINGESHWAR; 222526-MAINPUR",
    "Reporting manager": "jeetendra@openlinksfoundation.org",
    "District": "Dhamtari; Gariaband",
    "Division": "Raipur",
    "Location": "Gariaband",
    "Email": "shubhampatel.olf@gmail.com",
    "Mobile": "7999788310"
  },
  {
    "id": "OLF-24-074",
    "Block": "272801-LATUR; 272802-RENAPUR; 272803-AUSA; 272804-NILANGA; 272805-SHIRUR ANANTPAL; 272806-DEVANI; 272807-UDGIR; 272808-JALKOT; 272809-AHAMADPUR; 272810-CHAKUR; 272901-BHOOM; 272902-KALLAMB; 272903-LOHARA; 272904-OMERGA; 272905-OSMANABAD; 272906-PARANDA; 272907-TULJAPUR; 272908-WASHI",
    "State": "Maharashtra",
    "Mobile": "9657376071",
    "Location": "Dharashiv",
    "Email": "somnathswami.olf@gmail.com",
    "District": "Dharashiv; Latur",
    "Division": "Chhatrapati Sambhajinagar",
    "Dept": "Program Implementation PM",
    "Designation": "Associate Program Manager",
    "Name": "Somnath R Swami",
    "Reporting manager": "manoj@openlinksfoundation.org"
  },
  {
    "id": "OLF-25-081",
    "Division": "Bilaspur",
    "District": "Raigarh",
    "Reporting manager": "azharuddin@openlinksfoundation.org",
    "Name": "Payal Sinha",
    "Designation": "Sr. Project Officer",
    "Email": "payalsinha.olf@gmail.com",
    "Dept": "Program Implementation",
    "Location": "Raigarh",
    "State": "Chhattisgarh",
    "Mobile": "8319811527",
    "Block": "220409- KHARSIA; 220414- PUSSORE; 220415- RAIGARH; 220417- TAMNAR"
  },
  {
    "id": "OLF-25-088",
    "Block": "102001- MANSOORCHAK; 102002- BACHHWARA; 102003- CHERIYA BARIYARPUR; 102004- KHODAWANDPUR; 102005- SAHEBPUR KAMAL; 102006- MATIHANI; 102007- BIRPUR; 102008- BARAUNI; 102010- BEGUSARAI; 102011- BAKHRI; 102012- TEGHRA; 102013- DANDARI; 102014- SHAMHO AKHA KURHA; 102015- CHHAURAHI; 102016- BALIA; 102017- NAOKOTHI; 102018- BHAGWANPUR; 102019- GARHPURA; 272501-AMBEGAON; 272502-BARAMATI; 272503-BHOR; 272504-DAUND; 272505-HAVELI; 272506-INDAPUR; 272507-JUNNAR; 272508-KHED; 272509-MAVAL; 272510-MULSHI; 272511-PURANDAR; 272512-SHIRUR; 272513-VELHE; 272514-Aundh; 272515-Yerawada; 272516-Bibwewadi; 272517-Hadpasar; 272518-Pune City; 272519-PIMPRI; 272520-AKURDI; 272801-LATUR; 272802-RENAPUR; 272803-AUSA; 272804-NILANGA; 272805-SHIRUR ANANTPAL; 272806-DEVANI; 272807-UDGIR; 272808-JALKOT; 272809-AHAMADPUR; 272810-CHAKUR; 272901-BHOOM; 272902-KALLAMB; 272903-LOHARA; 272904-OMERGA; 272905-OSMANABAD; 272906-PARANDA; 272907-TULJAPUR; 272908-WASHI; 273001-AKKALKOT; 273002-BARSHI; 273003-KARMALA; 273004-MADHA; 273005-MALSHIRAS; 273006-MANGALWEDHA; 273007-MOHOL; 273008-PANDHARPUR; 273009-SANGOLA; 273010-SOLAPUR NORTH; 273011-SOLAPUR SOUTH; 273101-JAOLI; 273102-KARAD; 273103-KOREGAON; 273104-KHATAV; 273105-KHANDALA; 273106-MAHABALESHWAR; 273107-MAN; 273108-PATAN; 273109-PHALTAN; 273110-SATARA; 273111-WAI; 273401-SHAHUWADI; 273402-PANHALA; 273403-HATKALANGLE; 273404-SHIROL; 273405-KARVEER; 273406-GAGANBAWADA; 273407-RADHANAGARI; 273408-KAGAL; 273409-BHUDARGAD; 273410-AAJARA; 273411-GADHINGLAJ; 273412-CHANDGAD; 273510-SANGLIMNC",
    "Location": "Pune",
    "District": "Begusarai; Dharashiv; Kolhapur; Latur; Pimpri Chinchwad - MC; Pune; Pune - MC; Sangli - MC; Satara; Solapur",
    "Mobile": "9767954100",
    "Division": "Pune",
    "State": "Maharashtra",
    "Email": "manoj@openlinksfoundation.org",
    "Dept": "Program Implementation Div",
    "Name": "Manoj C Girase",
    "Designation": "Associate Division Manager",
    "Reporting manager": "Vishvajit@openlinksfoundation.org"
  },
  {
    "id": "OLF-25-091",
    "Division": "Pune",
    "Dept": "Program Implementation",
    "District": "Solapur",
    "Name": "Vasim N Shaikh",
    "Mobile": "7038879639",
    "Email": "vasim.olf@gmail.com",
    "Designation": "Project Officer",
    "Location": "Solapur",
    "State": "Maharashtra",
    "Reporting manager": "rahul@openlinksfoundation.org",
    "Block": "273001-AKKALKOT; 273006-MANGALWEDHA; 273007-MOHOL; 273009-SANGOLA; 273010-SOLAPUR NORTH; 273011-SOLAPUR SOUTH"
  },
  {
    "id": "OLF-25-095",
    "Dept": "Program Implementation",
    "Name": "Hemant Kumar Chandra",
    "State": "Chhattisgarh",
    "Reporting manager": "amit.k@openlinksfoundation.org",
    "Block": "221517-BASTAR; 221524-LOHANDIGUDA; 221529-BAKAWAND; 221530-BASTANAR; 221533-JAGDALPUR; 221523-TOKAPAL; 221504-DARBHA",
    "Mobile": "9685726693",
    "Division": "Bastar",
    "District": "Bastar",
    "Email": "hemantchandra.olf@gmail.com",
    "Location": "Sukma",
    "Designation": "Project Officer"
  },
  {
    "id": "OLF-25-097",
    "Location": "Durg",
    "Email": "sonumali.olf@gmail.com",
    "Designation": "Project Officer",
    "Division": "Durg",
    "District": "Durg",
    "Reporting manager": "tusharsahu@openlinksfoundation.org",
    "Dept": "Program Implementation",
    "Mobile": "9929718531",
    "Block": "221007-DURG; 221011-PATAN",
    "Name": "Sonu Mali",
    "State": "Chhattisgarh"
  },
  {
    "id": "OLF-25-102",
    "Location": "Dhamtari",
    "Email": "harni.olf@gmail.com",
    "Designation": "Project Officer",
    "District": "Dhamtari",
    "Division": "Raipur",
    "Reporting manager": "tusharsahu@openlinksfoundation.org",
    "Mobile": "7049096438",
    "Block": "221303-KURUD; 221330-DHAMTARI",
    "State": "Chhattisgarh",
    "Name": "Harni Sinha",
    "Dept": "Program Implementation"
  },
  {
    "id": "OLF-25-103",
    "Dept": "Program Implementation",
    "Reporting manager": "mohan@openlinksfoundation.org",
    "Name": "Hitesh B Bhalerao",
    "Email": "hiteshbhalerao.olf@gmail.com",
    "Designation": "Project Officer",
    "State": "Maharashtra",
    "District": "Jalgaon",
    "Mobile": "7972250030",
    "Division": "Nashik",
    "Location": "Jalgaon",
    "Block": "270301-AMALNER; 270302-BHADGAON; 270308-ERANDOL; 270309-JALGAON; 270310-JAMNER; 270312-PACHORA; 270313-PAROLA; 270315-YAWAL; JALGAON M. CORP."
  },
  {
    "id": "OLF-25-105",
    "Mobile": "9669402944",
    "Email": "narendrasahu.olf@gmail.com",
    "Block": "220904-CHURIA; 220911-RAJNANDGAON",
    "Designation": "Project Officer",
    "Reporting manager": "tusharsahu@openlinksfoundation.org",
    "Location": "Rajnandgaon",
    "Name": "Narendra Sahu",
    "Division": "Durg",
    "District": "Rajnandgaon",
    "State": "Chhattisgarh",
    "Dept": "Program Implementation"
  },
  {
    "id": "OLF-25-109",
    "Email": "aashish.olf@gmail.com",
    "Mobile": "9589346781",
    "Location": "Raipur",
    "Division": "Raipur",
    "District": "Raipur",
    "Designation": "Project Officer",
    "Block": "221104-DHARSHIWA; 221108-TILDA",
    "Name": "Aashish Nirmalkar",
    "Dept": "Program Implementation",
    "Reporting manager": "tusharsahu@openlinksfoundation.org",
    "State": "Chhattisgarh"
  },
  {
    "id": "OLF-25-112",
    "Email": "ariyak.olf@gmail.com",
    "District": "Begusarai",
    "Mobile": "7004518924",
    "Division": "Munger",
    "Block": "102002- BACHHWARA; 102004- KHODAWANDPUR; 102005- SAHEBPUR KAMAL; 102007- BIRPUR; 102011- BAKHRI",
    "Designation": "Project Officer",
    "State": "Bihar",
    "Name": "Ariya Kumari",
    "Location": "Begusarai",
    "Dept": "Program Implementation",
    "Reporting manager": "manoj@openlinksfoundation.org"
  },
  {
    "id": "OLF-25-121",
    "Designation": "Sr. Project Officer",
    "Mobile": "9199225123",
    "Email": "paramjeet.olf@gmail.com",
    "Reporting manager": "manoj@openlinksfoundation.org",
    "Dept": "Program Implementation",
    "Division": "Munger",
    "Block": "102010- BEGUSARAI; 102012- TEGHRA; 102014- SHAMHO AKHA KURHA",
    "District": "Begusarai",
    "Name": "Paramjeet Kumar",
    "State": "Bihar",
    "Location": "Begusarai"
  },
  {
    "id": "OLF-25-128",
    "Block": "272702-ASHTI; 272703-BEED; 272705-GEORAI; 272709-PATODA; 272710-SHIRUR; 272711-WADWANI; 272712-URC BEED",
    "State": "Maharashtra",
    "Mobile": "9665219715",
    "District": "Bid",
    "Division": "Chhatrapati Sambhajinagar",
    "Email": "sagargaikwad.olf@gmail.com",
    "Location": "Beed",
    "Dept": "Program Implementation",
    "Reporting manager": "amol.r@openlinksfoundation.org",
    "Name": "Sagar T Gaikwad",
    "Designation": "Project Officer"
  },
  {
    "id": "OLF-25-131",
    "Email": "mohan@openlinksfoundation.org",
    "Mobile": "7057616459",
    "Division": "Amravati",
    "District": "Buldhana",
    "Location": "Buldhana",
    "Reporting manager": "amol.k@openlinksfoundation.org",
    "Dept": "Program Implementation PM",
    "Status": "Active",
    "Block": "270401-BULDANA; 270402-CHIKHALI; 270403-KHAMGAON; 270404-DEULGAON RAJA; 270405-MOTALA; 270406-LOANR; 270407-MALAKAPUR; 270408-MEHAKAR; 270409-JALGAON JAMOD; 270410-NANDURA; 270411-SANGRAMPUR; 270412-SHEGAON; 270413-SINDKHED RAJA",
    "Designation": "Program Manager",
    "Name": "Mohan G Suralkar",
    "State": "Maharashtra"
  },
  {
    "id": "OLF-25-132",
    "Location": "Nashik",
    "Reporting manager": "pruthviraj@openlinksfoundation.org",
    "Dept": "Program Implementation",
    "Name": "Rakesh D Mahajan",
    "Division": "Nashik",
    "Designation": "Project Officer",
    "Email": "rakeshdm.olf@gmail.com",
    "District": "Nashik",
    "State": "Maharashtra",
    "Mobile": "9860607739",
    "Block": "272005-IGATPURI; 272008-NANDGAON; 272009-NASHIK; 272010-NIPHAD; 272012-SINNER; 272015-YEOLA; 272016-NASHIK URC-1"
  },
  {
    "id": "OLF-25-134",
    "Name": "Sangharakshit V Thaware",
    "Dept": "Program Implementation",
    "State": "Maharashtra",
    "Block": "271601 - HINGOLI; 271602 - SENGAON; 271603 - BASMATH; 271604 - KALAMNURI; 271605 - AUNDHA NAGNATH",
    "Reporting manager": "ajay@openlinksfoundation.org",
    "Status": "Active",
    "Location": "Hingoli",
    "Designation": "Project Officer",
    "Division": "Chhatrapati Sambhajinagar",
    "Email": "sangharakshit.olf@gmail.com",
    "District": "Hingoli",
    "Mobile": "7773943493"
  },
  {
    "id": "OLF-25-136",
    "State": "Maharashtra",
    "Reporting manager": "Vishvajit@openlinksfoundation.org",
    "Dept": "Program Implementation Div",
    "Mobile": "8689945394",
    "Name": "Shrikant S Sawant",
    "Block": "270101 - NANDURBAR; 270102 - NAVAPUR; 270103 - SHAHADA; 270104 - TALODA; 270105 - AKKALKUWA; 270106 - DHADGAON; 270301-AMALNER; 270302-BHADGAON; 270303-BHUSAWAL; 270304-BODWAD; 270305-CHALISGAON; 270306-CHOPDA; 270307-DHARANGAON; 270308-ERANDOL; 270309-JALGAON; 270310-JAMNER; 270311-MUKTAINAGAR; 270312-PACHORA; 270313-PAROLA; 270314-RAWER; 270315-YAWAL; 272001-BAGLAN; 272002-CHANDWAD; 272003-DEVLA; 272004-DINDORI; 272005-IGATPURI; 272006-KALWAN; 272007-MALEGAON; 272008-NANDGAON; 272009-NASHIK; 272010-NIPHAD; 272011-PEINT; 272012-SINNER; 272013-SURGANA; 272014-TRIMBAK; 272015-YEOLA; 272016-NASHIK URC-1; 272016-URC 1; 272018-URC 2; 272106-KALYAN DOMBIVLI-URC1; 272201-URC-1 BORIVALI; 272202-URC-2 KANDIVALI; 272203-URC-3 GOREGAON; 272204-URC-4 ANDHERI; 272205-URC-5 SANTACRUZ; 272206-URC-6 BHANDUP; 272207-URC-7 GHATKOPAR; 272208-URC-8 CHEMBUR; 272209-URC-9 KURLA; 272210-URC-10 PAREL; 272211-URC-11 DADAR; 272212-URC-12 BYCULLA; 272401 - ALIBAG; 272402 - KARJAT; 272403 - KHALAPUR; 272404 - MAHAD; 272405 - MANGAON; 272406 - MHASALA; 272407 - MURUD; 272408 - PANVEL; 272409 - PEN; 272410 - POLADPUR; 272411 - ROHA; 272412 - SUDHAGAD; 272413 - SHRIVARDHAN; 272414 - TALA; 272415 - URAN; 272601-AKOLE; 272602-JAMKHED; 272603-KOPARGAON; 272604-KARJAT; 272605-NAGAR; 272606-NEWASA; 272607-PARNER; 272608-PATHARDI; 272609-RAHURI; 272610-RAHATA; 272611-SHEVGAON; 272612-SANGAMNER; 272613-SHRIGONDA; 272614-SHRIRAMPOOR; 272615-MC AHMEDNAGAR; 273201-CHIPLUN; 273202-DAPOLI; 273203-GUHAGAR; 273204-KHED; 273205-LANJA; 273206-MANDANGAD; 273207-RAJAPUR; 273208-RATNAGIRI; 273209-SANGMESHWAR; 273603 - DAHANU; 273604-JAWAHAR; 273608 - MOKHADA; 273611 - PALGHAR; 273613 - TALASARI; 273617 - VASAI; 273618 - VIKRAMGAD; 273619 - WADA; Ambernath; Bhiwandi; JALGAON M. CORP.; Kalyan; Murbad; Shahapur",
    "Designation": "Division Manager",
    "Location": "MH",
    "District": "Ahilyanagar; Jalgaon; Mumbai Suburban; Nandurbar; Nashik; Nashik - MC; Palghar; Raigarh MH; Ratnagiri; Thane - KDMC; Thane-ZP",
    "Division": "",
    "Status": "Active",
    "Email": "shrikant@openlinksfoundation.org"
  },
  {
    "id": "OLF-25-139",
    "Division": "Pune",
    "Mobile": "6360179874",
    "District": "Solapur",
    "Email": "aapparao.olf@gmail.com",
    "Location": "Solapur",
    "Reporting manager": "rahul@openlinksfoundation.org",
    "Block": "273002-BARSHI; 273003-KARMALA; 273004-MADHA; 273005-MALSHIRAS; 273008-PANDHARPUR",
    "State": "Maharashtra",
    "Dept": "Program Implementation",
    "Name": "Aapparao S Rajle",
    "Designation": "Project Officer"
  },
  {
    "id": "OLF-25-140",
    "Name": "Dhammdeep S Bhadarge",
    "Dept": "Program Implementation",
    "State": "Maharashtra",
    "Block": "",
    "Mobile": "8788163573",
    "Location": "Nanded",
    "District": "Nanded",
    "Email": "dhammdeep.olf@gmail.com",
    "Division": "Chhatrapati Sambhajinagar",
    "Reporting manager": "ajay@openlinksfoundation.org",
    "Designation": "Project Officer"
  },
  {
    "id": "OLF-25-144",
    "Dept": "Program Implementation",
    "Reporting manager": "bharat@openlinksfoundation.org",
    "State": "Chhattisgarh",
    "District": "Raipur",
    "Name": "Moin R Khan",
    "Division": "Raipur",
    "Location": "Raipur",
    "Block": "",
    "Designation": "Project Officer",
    "Email": "moin@openlinksfoundation.org",
    "Mobile": "9300799926"
  },
  {
    "id": "OLF-25-146",
    "Location": "Wardha",
    "State": "Maharashtra",
    "Name": "Akash P Kulkarni",
    "Block": "270802 - ASHTI; 270805 - KARANJA; 270806 - SAMUDRAPUR; 270807 - SELOO",
    "Status": "Active",
    "District": "Wardha",
    "Dept": "Program Implementation",
    "Division": "Nagpur",
    "Designation": "Project Officer",
    "Reporting manager": "nitesh.olf@gmail.com",
    "Email": "akashkulkarni.olf@gmail.com",
    "Mobile": "8830214274"
  },
  {
    "id": "OLF-25-148",
    "Division": "Durg",
    "Email": "tusharsahu@openlinksfoundation.org",
    "District": "Durg; Kabirdham; Raipur; Rajnandgaon",
    "Location": "Rajnandgaon",
    "Reporting manager": "jeetendra@openlinksfoundation.org",
    "Mobile": "8269493773",
    "Block": "220801-BODLA; 220807-KAWARDHA; 220812-SAHASPUR LOHARA; 220813-PANDARIYA; 220904-CHURIA; 220905-DONGARGAON; 220906-DONGARGARH; 220911-RAJNANDGAON; 221006-DHAMDHA; 221007-DURG; 221011-PATAN; 221104-DHARSHIWA; 221106-ABHANPUR; 221108-TILDA; 221122-ARANG",
    "State": "Chhattisgarh",
    "Dept": "Program Implementation PM",
    "Designation": "Program Manager",
    "Name": "Tushar Sahu"
  },
  {
    "id": "OLF-25-150",
    "Email": "merajshaikh.olf@gmail.com",
    "Designation": "Project Officer",
    "Mobile": "8329637393",
    "Division": "Nagpur",
    "Block": "270904-SAONER; 270906-RAMTEK; 270907-MOUDA; 270908-PARSEONI; 270901-NARKHED; 270912-KUHI",
    "District": "Nagpur",
    "Name": "Meraj R Shaikh",
    "Reporting manager": "vishal@openlinksfoundation.org",
    "State": "Maharashtra",
    "Location": "Nagpur",
    "Dept": "Program Implementation"
  },
  {
    "id": "OLF-25-154",
    "Reporting manager": "rahulp@openlinksfoundation.org",
    "Dept": "Program Implementation",
    "Email": "vaibhavi@openlinksfoundation.org",
    "Designation": "Communications Manager",
    "Name": "Vaibhavi Ratish Kumar",
    "Mobile": "9930549856",
    "State": "Maharashtra",
    "Location": "Pune HO"
  },
  {
    "id": "OLF-25-155",
    "Mobile": "9004041944",
    "Designation": "Project Officer",
    "Email": "vaibhavyerekar.olf@gmail.com",
    "Reporting manager": "ajay@openlinksfoundation.org",
    "Block": "271501 - NANDED; 271502 - ARDHAPUR; 271503 - MUDKHED; 271511 - BHOKAR; 271513 - HADGAON; 271514 - HIMAYAT NAGAR; 271515 - KINWAT; 271516 - MAHOOR",
    "Location": "Nanded",
    "State": "Maharashtra",
    "Dept": "Program Implementation",
    "Division": "Chhatrapati Sambhajinagar",
    "District": "Nanded",
    "Name": "Vaibhav S Yerekar"
  },
  {
    "id": "OLF-25-156",
    "Dept": "Program Implementation",
    "Name": "Vikas B More",
    "Mobile": "9764095109",
    "Reporting manager": "shrikant@openlinksfoundation.org",
    "Email": "vikasmore.olf@gmail.com",
    "State": "Maharashtra",
    "Location": "Nandurbar",
    "Division": "Nashik",
    "District": "Nandurbar",
    "Block": "270103 - SHAHADA; 270104 - TALODA; 270106 - DHADGAON",
    "Designation": "Project Officer"
  },
  {
    "id": "OLF-26-162",
    "District": "Sangli - MC",
    "Division": "Pune",
    "Email": "mohin.olf@gmail.com",
    "Reporting manager": "manoj@openlinksfoundation.org",
    "Location": "Sangli",
    "Mobile": "8459285797",
    "Block": "273510-SANGLIMNC",
    "Designation": "Project Officer",
    "State": "Maharashtra",
    "Name": "Mohin Jamadar",
    "Dept": "Program Implementation"
  },
  {
    "id": "OLF-26-167",
    "District": "Bid; Jalna",
    "Block": "271801 - JALNA; 271802 - BADNAPUR; 271803 - AMBAD; 271804 - GHANSAWANGI; 271805 - PARTUR; 271806 - MANTHA; 271807 - BHOKARDAN; 271808 - JAFRABAD; 272701-AMBAJOGAI; 272702-ASHTI; 272703-BEED; 272704-DHARUR; 272705-GEORAI; 272706-KAIJ; 272707-MAJALGAON; 272708-PARLI; 272709-PATODA; 272710-SHIRUR; 272711-WADWANI; 272712-URC BEED",
    "Division": "Chhatrapati Sambhajinagar",
    "Designation": "Program Manager",
    "Reporting manager": "Vishvajit@openlinksfoundation.org",
    "Status": "Active",
    "Location": "Beed",
    "State": "Maharashtra",
    "Dept": "Program Implementation PM",
    "Email": "amol.r@openlinksfoundation.org",
    "Name": "Amol S Rathod",
    "Mobile": "9604863031"
  },
  {
    "id": "OLF-26-168",
    "Dept": "Program Implementation",
    "Name": "Ganesh S Singare",
    "Division": "Nashik",
    "Designation": "Project Officer",
    "District": "Ahilyanagar",
    "Email": "ganeshsingare.olf@gmail.com",
    "Location": "Ahilyanagar",
    "State": "Maharashtra",
    "Mobile": "9730243447",
    "Reporting manager": "amol.r@openlinksfoundation.org",
    "Block": "272601-AKOLE; 272603-KOPARGAON; 272605-NAGAR; 272607-PARNER; 272610-RAHATA; 272612-SANGAMNER; 272613-SHRIGONDA; 272615-MC AHMEDNAGAR"
  },
  {
    "id": "OLF-26-171",
    "Name": "Rahul Are",
    "Dept": "Program Implementation PM",
    "State": "Maharashtra",
    "Location": "Pune",
    "Division": "Pune",
    "Reporting manager": "manoj@openlinksfoundation.org",
    "Block": "272501-AMBEGAON; 272502-BARAMATI; 272503-BHOR; 272504-DAUND; 272505-HAVELI; 272506-INDAPUR; 272507-JUNNAR; 272508-KHED; 272509-MAVAL; 272510-MULSHI; 272511-PURANDAR; 272512-SHIRUR; 272513-VELHE; 272514-Aundh; 272515-Yerawada; 272516-Bibwewadi; 272517-Hadpasar; 272518-Pune City; 272519-PIMPRI; 272520-AKURDI; 273001-AKKALKOT; 273002-BARSHI; 273003-KARMALA; 273004-MADHA; 273005-MALSHIRAS; 273006-MANGALWEDHA; 273007-MOHOL; 273008-PANDHARPUR; 273009-SANGOLA; 273010-SOLAPUR NORTH; 273011-SOLAPUR SOUTH",
    "District": "Pimpri Chinchwad - MC; Pune; Pune - MC; Solapur",
    "Designation": "Program Manager",
    "Email": "rahul@openlinksfoundation.org",
    "Mobile": "9665577704"
  },
  {
    "id": "OLF-26-174",
    "Designation": "Project Officer",
    "Email": "mayurtembe.olf@gmail.com",
    "Dept": "Program Implementation",
    "Reporting manager": "shrikant@openlinksfoundation.org",
    "Block": "272401 - ALIBAG; 272402 - KARJAT; 272403 - KHALAPUR; 272404 - MAHAD; 272405 - MANGAON; 272406 - MHASALA; 272407 - MURUD; 272408 - PANVEL; 272409 - PEN; 272410 - POLADPUR; 272411 - ROHA; 272412 - SUDHAGAD; 272413 - SHRIVARDHAN; 272414 - TALA; 272415 - URAN",
    "Mobile": "8600673043",
    "Location": "Raigad",
    "Name": "Mayur M Tembe",
    "Division": "Konkan",
    "State": "Maharashtra",
    "District": "Raigarh MH"
  },
  {
    "id": "OLF-26-175",
    "Designation": "Project Officer",
    "Mobile": "7559285799",
    "Name": "Prashant S Chitte",
    "Reporting manager": "pruthviraj@openlinksfoundation.org",
    "Email": "prashantchitte.olf@gmail.com",
    "Dept": "Program Implementation",
    "State": "Maharashtra",
    "Location": "Ahilyanagar",
    "Division": "Nashik",
    "District": "Ahilyanagar",
    "Block": "272602-JAMKHED; 272604-KARJAT; 272606-NEWASA; 272608-PATHARDI; 272609-RAHURI; 272611-SHEVGAON; 272614-SHRIRAMPOOR"
  },
  {
    "id": "OLF-26-176",
    "Email": "pruthviraj@openlinksfoundation.org",
    "Mobile": "7350435512",
    "Reporting manager": "shrikant@openlinksfoundation.org",
    "Dept": "Program Implementation PM",
    "Block": "270101 - NANDURBAR; 270102 - NAVAPUR; 270103 - SHAHADA; 270104 - TALODA; 270105 - AKKALKUWA; 270106 - DHADGAON; 270301-AMALNER; 270302-BHADGAON; 270303-BHUSAWAL; 270304-BODWAD; 270305-CHALISGAON; 270306-CHOPDA; 270307-DHARANGAON; 270308-ERANDOL; 270309-JALGAON; 270310-JAMNER; 270311-MUKTAINAGAR; 270312-PACHORA; 270313-PAROLA; 270314-RAWER; 270315-YAWAL; 272001-BAGLAN; 272002-CHANDWAD; 272003-DEVLA; 272004-DINDORI; 272005-IGATPURI; 272006-KALWAN; 272007-MALEGAON; 272008-NANDGAON; 272009-NASHIK; 272010-NIPHAD; 272011-PEINT; 272012-SINNER; 272013-SURGANA; 272014-TRIMBAK; 272015-YEOLA; 272016-NASHIK URC-1; 272016-URC 1; 272018-URC 2; 272601-AKOLE; 272602-JAMKHED; 272603-KOPARGAON; 272604-KARJAT; 272605-NAGAR; 272606-NEWASA; 272607-PARNER; 272608-PATHARDI; 272609-RAHURI; 272610-RAHATA; 272611-SHEVGAON; 272612-SANGAMNER; 272613-SHRIGONDA; 272614-SHRIRAMPOOR; 272615-MC AHMEDNAGAR; JALGAON M. CORP.",
    "Name": "Pruthviraj A Chavhan",
    "Location": "Nashik",
    "Division": "Nashik",
    "Designation": "Program Manager",
    "District": "Ahilyanagar; Jalgaon; Nandurbar; Nashik; Nashik - MC",
    "State": "Maharashtra"
  },
  {
    "id": "OLF-26-177",
    "Email": "manik@openlinksfoundation.org",
    "Location": "Thane",
    "Division": "Konkan",
    "District": "Mumbai Suburban; Palghar; Raigarh MH; Ratnagiri; Thane - KDMC; Thane-ZP",
    "Name": "Manik D Gaikwad",
    "Block": "272106-KALYAN DOMBIVLI-URC1; 272201-URC-1 BORIVALI; 272202-URC-2 KANDIVALI; 272203-URC-3 GOREGAON; 272204-URC-4 ANDHERI; 272205-URC-5 SANTACRUZ; 272206-URC-6 BHANDUP; 272207-URC-7 GHATKOPAR; 272208-URC-8 CHEMBUR; 272209-URC-9 KURLA; 272210-URC-10 PAREL; 272211-URC-11 DADAR; 272212-URC-12 BYCULLA; 272401 - ALIBAG; 272402 - KARJAT; 272403 - KHALAPUR; 272404 - MAHAD; 272405 - MANGAON; 272406 - MHASALA; 272407 - MURUD; 272408 - PANVEL; 272409 - PEN; 272410 - POLADPUR; 272411 - ROHA; 272412 - SUDHAGAD; 272413 - SHRIVARDHAN; 272414 - TALA; 272415 - URAN; 273201-CHIPLUN; 273202-DAPOLI; 273203-GUHAGAR; 273204-KHED; 273205-LANJA; 273206-MANDANGAD; 273207-RAJAPUR; 273208-RATNAGIRI; 273209-SANGMESHWAR; 273603 - DAHANU; 273604-JAWAHAR; 273608 - MOKHADA; 273611 - PALGHAR; 273613 - TALASARI; 273617 - VASAI; 273618 - VIKRAMGAD; 273619 - WADA; Ambernath; Bhiwandi; Kalyan; Murbad; Shahapur",
    "Mobile": "8793586895",
    "Dept": "Program Implementation PM",
    "Designation": "Program Manager",
    "Reporting manager": "shrikant@openlinksfoundation.org",
    "State": "Maharashtra"
  },
  {
    "id": "OLF-26-179",
    "Mobile": "9021120887",
    "Designation": "Project Officer",
    "Reporting manager": "vishal@openlinksfoundation.org",
    "Location": "Bhandara",
    "Email": "laxmikant.olf@gmail.com",
    "Division": "Nagpur",
    "District": "Bhandara",
    "Block": "271001-BHANDARA; 271002-MOHADI; 271003-TUMSAR; 271004-SAKOLI; 271005-LAKHANI; 271006-LAKHANDUR; 271007-PAUNI",
    "Dept": "Program Implementation",
    "State": "Maharashtra",
    "Name": "Laxmikant M Kodane"
  },
  {
    "id": "OLF-26-180",
    "Mobile": "9834500648",
    "Email": "sandip.olf@gmail.com",
    "District": "Jalna",
    "Block": "271801 - JALNA; 271802 - BADNAPUR; 271803 - AMBAD; 271804 - GHANSAWANGI; 271805 - PARTUR; 271806 - MANTHA; 271807 - BHOKARDAN; 271808 - JAFRABAD",
    "Division": "Chhatrapati Sambhajinagar",
    "Location": "Jalna",
    "Reporting manager": "amol.r@openlinksfoundation.org",
    "State": "Maharashtra",
    "Designation": "Sr. Project Officer",
    "Name": "Sandip M Sabale",
    "Dept": "Program Implementation"
  },
  {
    "id": "OLF-26-181",
    "Location": "Hingoli",
    "Dept": "Program Implementation PM",
    "Name": "Ajay U Ingale",
    "Status": "Active",
    "Email": "ajay@openlinksfoundation.org",
    "Reporting manager": "Vishvajit@openlinksfoundation.org",
    "Division": "Chhatrapati Sambhajinagar",
    "District": "Hingoli; Nanded",
    "State": "Maharashtra",
    "Mobile": "8459218288",
    "Block": "271501 - NANDED; 271502 - ARDHAPUR; 271503 - MUDKHED; 271504 - LOHA; 271505 - KANDHAR; 271506 - MUKHED; 271507 - DEGLOOR; 271508 - BILOLI; 271509 - NAIGAON; 271510 - DHARMABAD; 271511 - BHOKAR; 271512 - UMRI; 271513 - HADGAON; 271514 - HIMAYAT NAGAR; 271515 - KINWAT; 271516 - MAHOOR; 271517 - NANDED M.C.; 271601 - HINGOLI; 271602 - SENGAON; 271603 - BASMATH; 271604 - KALAMNURI; 271605 - AUNDHA NAGNATH",
    "Designation": "Program Manager"
  },
  {
    "id": "OLF-26-184",
    "Designation": "Project Officer",
    "Block": "272903-LOHARA; 272904-OMERGA; 272905-OSMANABAD; 272907-TULJAPUR",
    "State": "Maharashtra",
    "Mobile": "7768098834",
    "District": "Dharashiv",
    "Division": "Chhatrapati Sambhajinagar",
    "Email": "manojbiradar.olf@gmail.com",
    "Dept": "Program Implementation",
    "Location": "Dharashiv",
    "Reporting manager": "manoj@openlinksfoundation.org",
    "Name": "Manoj S Biradar"
  },
  {
    "id": "OLF-26-193",
    "Mobile": "8080016774",
    "Email": "balkrishna.olf@gmail.com",
    "Reporting manager": "manik@openlinksfoundation.org",
    "Division": "Konkan",
    "District": "Thane - KDMC",
    "Block": "272106-KALYAN DOMBIVLI-URC1",
    "Name": "Balkrishna V Panchal",
    "State": "Maharashtra",
    "Designation": "Project Officer",
    "Dept": "Program Implementation",
    "Location": "Thane"
  },
  {
    "id": "OLF-26-194",
    "District": "Buldhana",
    "Block": "270401-BULDANA; 270402-CHIKHALI; 270404-DEULGAON RAJA; 270406-LOANR; 270408-MEHAKAR; 270413-SINDKHED RAJA",
    "Division": "Amravati",
    "Location": "Buldhana",
    "State": "Maharashtra",
    "Designation": "Project Officer",
    "Email": "saurabhvarade.olf@gmail.com",
    "Reporting manager": "mohan@openlinksfoundation.org",
    "Mobile": "8850787503",
    "Name": "Saurabh A Varade",
    "Dept": "Program Implementation"
  },
  {
    "id": "OLF-26-197",
    "Block": "234504-KHAIRLANJI; 234505-PARASWADA; 234506-LAL BURRA; 234508-LANJI; 234509-BAIHAR; 234510-BIRSA",
    "Status": "Active",
    "State": "Madhya Pradesh",
    "Designation": "Project Officer",
    "District": "Balaghat",
    "Email": "bhupendradhuware.olf@gmail.com",
    "Division": "Jabalpur",
    "Location": "Balaghat",
    "Mobile": "9009741102",
    "Name": "Bhupendra Dhuware",
    "Reporting manager": "abhijeet@openlinksfoundation.org",
    "Dept": "Program Implementation"
  },
  {
    "id": "OLF-26-198",
    "Mobile": "7249831454",
    "Location": "Kolhapur",
    "Division": "Pune",
    "Name": "Tejas S Gaikwad",
    "District": "Kolhapur",
    "Dept": "Program Implementation",
    "Email": "tejas.olf@gmail.com",
    "Reporting manager": "manoj@openlinksfoundation.org",
    "State": "Maharashtra",
    "Block": "273401-SHAHUWADI; 273402-PANHALA; 273403-HATKALANGLE; 273404-SHIROL; 273405-KARVEER; 273406-GAGANBAWADA; 273407-RADHANAGARI; 273408-KAGAL; 273409-BHUDARGAD; 273410-AAJARA; 273411-GADHINGLAJ; 273412-CHANDGAD",
    "Designation": "Project Officer"
  },
  {
    "id": "OLF-26-202",
    "Location": "Yavatmal",
    "Dept": "Program Implementation",
    "Name": "Amardip B Wahule",
    "Division": "Amravati",
    "Email": "amardip.olf@gmail.com",
    "District": "Yavatmal",
    "State": "Maharashtra",
    "Reporting manager": "raghunath@openlinksfoundation.org",
    "Mobile": "9623376039",
    "Designation": "Project Officer (Maharashtra)",
    "Block": "271401 - ARNI; 271404 - DIGRAS; 271407 - MAHAGAON; 271411 - PUSAD; 271413 - UMARKHED"
  },
  {
    "id": "OLF-26-203",
    "Dept": "Program Implementation",
    "Location": "Dhule",
    "Mobile": "8600562352",
    "Name": "Sandesh S Pol",
    "Reporting manager": "shrikant@openlinksfoundation.org",
    "Division": "Nashik",
    "Email": "sandeshpol.olf@gmail.com",
    "State": "Maharashtra",
    "Designation": "Project Officer"
  },
  {
    "id": "OLF-26-204",
    "Reporting manager": "raghunath@openlinksfoundation.org",
    "Block": "270701 - ACHALPUR; 270703 - ANJANGAON SURJI; 270705 - CHANDUR BZ; 270706 - CHIKHALDARA; 270709 - DHARNI",
    "Mobile": "9131515783",
    "State": "Maharashtra",
    "Designation": "Project Officer",
    "Email": "abhishek.bansalolf@gmail.com",
    "Location": "Amravati",
    "District": "Amravati",
    "Division": "Amravati",
    "Name": "Abhishek Bansal",
    "Dept": "Program Implementation"
  },
  {
    "id": "OLF-26-206",
    "Block": "220301-BAGICHA; 220304-DULDULA; 220307-JASHPUR; 220312-MANORA",
    "District": "Jashpur",
    "Division": "Surguja",
    "Location": "Jashpur",
    "Status": "Active",
    "State": "Chhattisgarh",
    "Email": "biplab.olf@gmail.com",
    "Name": "Biplab Debsarma",
    "Dept": "Program Implementation",
    "Mobile": "9851707730",
    "Designation": "Project Officer",
    "Reporting manager": "somnath.olf@gmail.com"
  },
  {
    "id": "OLF-26-207",
    "Block": "270707 - CHANDUR RLY; 270710 - DHAMANGAON RLY; 270711 - MORSHI; 270713 - TIOSA; 270714 - WARUD",
    "Location": "Amravati",
    "District": "Amravati",
    "Division": "Amravati",
    "State": "Maharashtra",
    "Designation": "Project Officer",
    "Email": "deepakgayakwad.olf@gmail.com",
    "Reporting manager": "raghunath@openlinksfoundation.org",
    "Mobile": "6265738122",
    "Name": "Deepak Kumar",
    "Dept": "Program Implementation"
  },
  {
    "id": "OLF-26-208",
    "Email": "kanha.olf@gmail.com",
    "Designation": "Project Officer",
    "Block": "273604-JAWAHAR; 273608 - MOKHADA; 273611 - PALGHAR; 273618 - VIKRAMGAD",
    "Name": "Kanha Saini",
    "Mobile": "9636581315",
    "Location": "Palghar",
    "Dept": "Program Implementation",
    "Reporting manager": "manik@openlinksfoundation.org",
    "Division": "Konkan",
    "District": "Palghar",
    "State": "Maharashtra"
  },
  {
    "id": "OLF-26-209",
    "Name": "Kuldeep Kumar",
    "State": "Chhattisgarh",
    "Dept": "Program Implementation",
    "Block": "220601-AKALTARA; 220602-BALODA; 220604-BAMHNINDIH; 220617-NAWAGARH; 220619-PAMGARH",
    "Reporting manager": "jeetendra@openlinksfoundation.org",
    "Location": "Bastar",
    "Email": "kuldeepkumar.olf@gmail.com",
    "District": "Janjgir - Champa",
    "Division": "Bilaspur",
    "Mobile": "7518353196",
    "Designation": "Project Officer"
  },
  {
    "id": "OLF-26-210",
    "Dept": "Program Implementation",
    "State": "Chhattisgarh",
    "Name": "Kumari Priya",
    "Reporting manager": "bharat@openlinksfoundation.org",
    "Location": "Raipur",
    "Email": "kumari.priya.olf@gmail.com",
    "Designation": "Project Officer",
    "District": "Raipur",
    "Mobile": "6206386040",
    "Division": "Raipur"
  },
  {
    "id": "OLF-26-212",
    "Location": "Akola",
    "Name": "Sachin S Gawai",
    "Designation": "Project Officer",
    "State": "Maharashtra",
    "Dept": "Program Implementation",
    "District": "Akola",
    "Division": "Amravati",
    "Reporting manager": "mohan@openlinksfoundation.org",
    "Email": "sachingawai.olf@gmail.com",
    "Mobile": "9307801641"
  },
  {
    "id": "OLF-26-213",
    "Name": "Shalu N Bijewar",
    "Mobile": "8007572164",
    "Dept": "Program Implementation",
    "Reporting manager": "vishal@openlinksfoundation.org",
    "Email": "shalu.olf@gmail.com",
    "District": "Gondia",
    "Division": "Nagpur",
    "State": "Maharashtra",
    "Location": "Gondia",
    "Designation": "Project Officer"
  },
  {
    "id": "OLF-26-214",
    "Email": "shubhamkamble.olf@gmail.com",
    "Mobile": "9049661072",
    "Reporting manager": "manoj@openlinksfoundation.org",
    "Dept": "Program Implementation",
    "Block": "272801-LATUR; 272802-RENAPUR; 272803-AUSA; 272804-NILANGA; 272805-SHIRUR ANANTPAL",
    "Division": "Chhatrapati Sambhajinagar",
    "Name": "Shubham D Kamble",
    "District": "Latur",
    "Location": "Latur",
    "Designation": "Project Officer",
    "State": "Maharashtra"
  },
  {
    "id": "OLF-26-216",
    "Email": "tejpal.olf@gmail.com",
    "Designation": "Project Officer",
    "Reporting manager": "manik@openlinksfoundation.org",
    "Block": "273603 - DAHANU; 273613 - TALASARI; 273617 - VASAI; 273619 - WADA",
    "Name": "Tejpal Chopra",
    "Mobile": "9982009626",
    "Division": "Konkan",
    "Dept": "Program Implementation",
    "District": "Palghar",
    "Location": "Palghar",
    "State": "Maharashtra"
  },
  {
    "id": "OLF-26-217",
    "Dept": "Program Implementation",
    "State": "Maharashtra",
    "Name": "Vaibhav S Jadhav",
    "Block": "271408 - MAREGAON; 271410 - PANDHARKAWADA; 271412 - RALEGAON; 271414 - WANI; 271416 - ZARI",
    "Location": "Yavatmal",
    "Designation": "Project Officer",
    "Email": "vaibhavjadhav.olf@gmail.com",
    "Reporting manager": "raghunath@openlinksfoundation.org",
    "District": "Yavatmal",
    "Division": "Amravati",
    "Mobile": "9075380030"
  },
  {
    "id": "OLF-26-218",
    "Email": "yogmay.olf@gmail.com",
    "Designation": "Project Officer",
    "Dept": "Program Implementation",
    "Mobile": "8109815699",
    "Block": "222505-CHHURA; 222519-GARIABAND; 222523-FINGESHWAR",
    "Location": "Gariyaband",
    "Reporting manager": "shubhampatel.olf@gmail.com",
    "Name": "Yogmay Pradhan",
    "Division": "Raipur",
    "State": "Chhattisgarh",
    "District": "Gariaband"
  },
  {
    "id": "OLF-26-219",
    "Dept": "Program Implementation",
    "State": "Chhattisgarh",
    "Location": "Dhamtari",
    "Name": "Abhishek Kumar",
    "Designation": "Project Officer",
    "District": "Dhamtari",
    "Division": "Raipur",
    "Block": "221313-NAGRI; 221327-MAGARLOD",
    "Mobile": "6205852285",
    "Reporting manager": "tusharsahu@openlinksfoundation.org",
    "Email": "abhishek.kumar4olf@gmail.com"
  },
  {
    "id": "OLF-26-220",
    "Reporting manager": "jeetendra@openlinksfoundation.org",
    "Mobile": "6386516927",
    "Designation": "Project Officer",
    "Dept": "Program Implementation",
    "Name": "Abhishek Tripati",
    "Email": "abhishektripathi.olf@gmail.com",
    "State": "Chhattisgarh",
    "Location": "Dantewada",
    "Division": "Bastar",
    "District": "Dantewada",
    "Block": "221615-KATEKALYAN; 221619-KUAKONDA"
  },
  {
    "id": "OLF-26-221",
    "Dept": "Program Implementation",
    "Email": "amanpathak.olf@gmail.com",
    "Name": "Aman Pathak",
    "State": "Chhattisgarh",
    "Location": "Gariyaband",
    "Mobile": "7355045078",
    "Designation": "Project Officer",
    "Reporting manager": "shubhampatel.olf@gmail.com",
    "Division": "Raipur",
    "Block": "222514-DEOBHOG; 222526-MAINPUR",
    "District": "Gariaband"
  },
  {
    "id": "OLF-26-222",
    "Block": "220305-FARSABAHAR; 220308-KANSABEL; 220310-KUNKURI; 220313-PATHALGAON",
    "District": "Jashpur",
    "Division": "Surguja",
    "Reporting manager": "somnath.olf@gmail.com",
    "Mobile": "9835494387",
    "Location": "Jashpur",
    "State": "Chhattisgarh",
    "Email": "anandkumartoppo.olf@gmail.com",
    "Name": "Anand Kumar Toppo",
    "Dept": "Program Implementation",
    "Designation": "Project Officer",
    "Status": "Active"
  },
  {
    "id": "OLF-26-223",
    "Location": "Durg",
    "Dept": "Program Implementation",
    "Name": "Ananya Kumari",
    "State": "Chhattisgarh",
    "Block": "221006-DHAMDHA",
    "District": "Durg",
    "Division": "Durg",
    "Reporting manager": "tusharsahu@openlinksfoundation.org",
    "Designation": "Project Officer",
    "Email": "ananyakumari.olf@gmail.com",
    "Mobile": "9204221634"
  },
  {
    "id": "OLF-26-224",
    "Location": "Sukma",
    "Mobile": "8126657641",
    "Email": "angadsingh.olf@gmail.com",
    "District": "Bastar",
    "Reporting manager": "jeetendra@openlinksfoundation.org",
    "Division": "Bastar",
    "Block": "221504-DARBHA; 221523-TOKAPAL; 221530-BASTANAR; 221533-JAGDALPUR",
    "Dept": "Program Implementation",
    "State": "Chhattisgarh",
    "Designation": "Project Officer",
    "Name": "Angad Singh"
  },
  {
    "id": "OLF-26-225",
    "District": "Dharashiv",
    "Division": "Chhatrapati Sambhajinagar",
    "Reporting manager": "manoj@openlinksfoundation.org",
    "Block": "272901-BHOOM; 272902-KALLAMB; 272906-PARANDA; 272908-WASHI",
    "Mobile": "8769098159",
    "State": "Maharashtra",
    "Location": "Dharashiv",
    "Designation": "Project Officer",
    "Email": "ganeshsingh.olf@gmail.com",
    "Name": "Ganesh Singh",
    "Dept": "Program Implementation"
  },
  {
    "id": "OLF-26-226",
    "Mobile": "6232108995",
    "Dept": "Program Implementation",
    "Name": "Khushi Raghuwanshi",
    "Email": "khushiraghuwanshi.olf@gmail.com",
    "State": "Chhattisgarh",
    "Division": "Durg",
    "District": "Rajnandgaon",
    "Designation": "Project Officer",
    "Reporting manager": "tusharsahu@openlinksfoundation.org",
    "Block": "220905-DONGARGAON; 220906-DONGARGARH",
    "Location": "Rajnandgaon"
  },
  {
    "id": "OLF-26-227",
    "Dept": "Program Implementation",
    "State": "Madhya Pradesh",
    "Name": "Pratiksha Baghel",
    "Block": "234401-SEONI; 234402-BARGHAT; 234403-KEOLARI; 234405-CHHAPARA",
    "Status": "Active",
    "Reporting manager": "abhijeet@openlinksfoundation.org",
    "Designation": "Project Officer",
    "District": "Seoni",
    "Division": "Jabalpur",
    "Location": "Seoni",
    "Email": "pratikshabaghel.olf@gmail.com",
    "Mobile": "9131018466"
  },
  {
    "id": "OLF-26-228",
    "Reporting manager": "azharuddin@openlinksfoundation.org",
    "Block": "220403- DHARAMJAIGARH; 220406- GHARGHODA; 220411- LAILUNGA",
    "Location": "Raigarh",
    "Designation": "Project Officer",
    "District": "Raigarh",
    "Mobile": "6386482590",
    "Division": "Bilaspur",
    "State": "Chhattisgarh",
    "Email": "saurabhverma.olf@gmail.com",
    "Name": "Saurabh Verma",
    "Dept": "Program Implementation"
  },
  {
    "id": "OLF-26-229",
    "State": "Chhattisgarh",
    "Designation": "Project Officer",
    "District": "Kabirdham",
    "Division": "Durg",
    "Email": "sumanmaji.olf@gmail.com",
    "Mobile": "9064181044",
    "Location": "Kabirdham",
    "Dept": "Program Implementation",
    "Name": "Suman Maji",
    "Reporting manager": "jeetendra@openlinksfoundation.org"
  },
  {
    "id": "OLF-26-230",
    "Block": "270801 - ARVI; 270803 - DEOLI; 270804 - HINGANGHAT; 270808 - WARDHA",
    "District": "Wardha",
    "Division": "Nagpur",
    "Mobile": "8459073222",
    "Location": "Wardha",
    "State": "Maharashtra",
    "Email": "suvarna.olf@gmail.com",
    "Name": "Suvarna P Bhondve",
    "Designation": "Project Officer",
    "Dept": "Program Implementation",
    "Status": "Active",
    "Reporting manager": "nitesh.olf@gmail.com"
  },
  {
    "id": "OLF-26-231",
    "Block": "272003-DEVLA; 272007-MALEGAON; 272016-URC 1; 272018-URC 2",
    "Reporting manager": "pruthviraj@openlinksfoundation.org",
    "State": "Maharashtra",
    "Designation": "Project Officer",
    "Dept": "Program Implementation",
    "Email": "tawheed.olf@gmail.com",
    "Location": "Nashik",
    "Name": "Tawheed U Islam",
    "Mobile": "9149874963",
    "Division": "Nashik",
    "District": "Nashik; Nashik - MC"
  },
  {
    "id": "OLF-26-232",
    "Dept": "Program Implementation",
    "Name": "Tejal A Shinde",
    "Email": "tejal.olf@gmail.com",
    "Designation": "Project Officer",
    "Reporting manager": "shrikant@openlinksfoundation.org",
    "Location": "Ratnagiri",
    "State": "Maharashtra",
    "Mobile": "9673485732",
    "Block": "273201-CHIPLUN; 273202-DAPOLI; 273203-GUHAGAR; 273204-KHED; 273205-LANJA; 273206-MANDANGAD; 273207-RAJAPUR; 273208-RATNAGIRI; 273209-SANGMESHWAR",
    "Division": "Konkan",
    "District": "Ratnagiri"
  },
  {
    "id": "OLF-26-233",
    "State": "Bihar",
    "District": "Begusarai",
    "Division": "Munger",
    "Location": "Begusarai",
    "Dept": "Program Implementation",
    "Name": "Vishal Kumar",
    "Block": "102001- MANSOORCHAK; 102008- BARAUNI; 102013- DANDARI; 102015- CHHAURAHI; 102019- GARHPURA",
    "Reporting manager": "manoj@openlinksfoundation.org",
    "Designation": "Project Officer",
    "Mobile": "8051633500",
    "Email": "vishaljaiswal.olf@gmail.com"
  },
  {
    "id": "OLF-26-234",
    "State": "Maharashtra",
    "Location": "Nandurbar",
    "Designation": "Project Officer",
    "District": "Nandurbar",
    "Name": "Yash Pandey",
    "Division": "Nashik",
    "Mobile": "9131905967",
    "Dept": "Program Implementation",
    "Block": "270101 - NANDURBAR; 270102 - NAVAPUR; 270105 - AKKALKUWA",
    "Reporting manager": "shrikant@openlinksfoundation.org",
    "Email": "yashpandey.olf@gmail.com"
  },
  {
    "id": "OLF-26-235",
    "Block": "221106-ABHANPUR; 221122-ARANG",
    "District": "Raipur",
    "Division": "Raipur",
    "Designation": "Project Officer",
    "Mobile": "7417129792",
    "Location": "Raipur",
    "State": "Chhattisgarh",
    "Email": "ziaullah.olf@gmail.com",
    "Name": "Ziaullah",
    "Dept": "Program Implementation",
    "Reporting manager": "tusharsahu@openlinksfoundation.org"
  },
  {
    "id": "OLF-26-237",
    "State": "Maharashtra",
    "Reporting manager": "amol.r@openlinksfoundation.org",
    "Dept": "Program Implementation",
    "Name": "Ankit Kumar",
    "Mobile": "8105382544",
    "Block": "272001-BAGLAN; 272002-CHANDWAD; 272004-DINDORI; 272006-KALWAN; 272011-PEINT; 272013-SURGANA; 272014-TRIMBAK",
    "Designation": "Project Officer",
    "Location": "Beed",
    "District": "Nashik",
    "Division": "Nashik",
    "Email": "ankitkumar13.olf@gmail.com"
  },
  {
    "id": "OLF-26-238",
    "Reporting manager": "manoj@openlinksfoundation.org",
    "Location": "Begusarai",
    "State": "Bihar",
    "District": "Begusarai",
    "Division": "Munger",
    "Designation": "Project Officer",
    "Email": "sanskriti.olf@gmail.com",
    "Dept": "Program Implementation",
    "Mobile": "8409732134",
    "Name": "Sanskriti Singh"
  },
  {
    "id": "OLF-26-239",
    "Block": "273101-JAOLI; 273102-KARAD; 273103-KOREGAON; 273104-KHATAV; 273105-KHANDALA; 273106-MAHABALESHWAR; 273107-MAN; 273108-PATAN; 273109-PHALTAN; 273110-SATARA; 273111-WAI",
    "Designation": "Project Officer",
    "State": "Maharashtra",
    "Name": "Yogesh V Jagtap",
    "Email": "yogesh.olf@gmail.com",
    "Location": "Satara",
    "Reporting manager": "manoj@openlinksfoundation.org",
    "Dept": "Program Implementation",
    "Mobile": "7083642572",
    "District": "Satara",
    "Division": "Pune"
  },
  {
    "id": "OLF-26-241",
    "Mobile": "8482981188",
    "Location": "Akola",
    "Division": "Amravati",
    "District": "Amravati; Amravati - MC; Buldhana; Washim; Yavatmal",
    "Dept": "Program Implementation Div",
    "Designation": "Division Manager",
    "Name": "Amol Kukade",
    "Email": "amol.k@openlinksfoundation.org",
    "State": "Maharashtra",
    "Block": "270401-BULDANA; 270402-CHIKHALI; 270403-KHAMGAON; 270404-DEULGAON RAJA; 270405-MOTALA; 270406-LOANR; 270407-MALAKAPUR; 270408-MEHAKAR; 270409-JALGAON JAMOD; 270410-NANDURA; 270411-SANGRAMPUR; 270412-SHEGAON; 270413-SINDKHED RAJA; 27060-KARANJA LAD; 27060-MALEGAON; 27060-MANGRULPIR; 27060-RISOD; 27060-WASHIM; 270604-MANORA; 270701 - ACHALPUR; 270702 - AMRAVATI; 270703 - ANJANGAON SURJI; 270704 - BHATKULI; 270705 - CHANDUR BZ; 270706 - CHIKHALDARA; 270707 - CHANDUR RLY; 270708 - DARYAPUR; 270709 - DHARNI; 270710 - DHAMANGAON RLY; 270711 - MORSHI; 270712 - NANDGAON KH; 270713 - TIOSA; 270714 - WARUD; 270715 - AMRAVATI MNP; 271401 - ARNI; 271402 - BABHULGAON; 271403 - DARWHA; 271404 - DIGRAS; 271405 - GHATANJI; 271406 - KALAMB; 271407 - MAHAGAON; 271408 - MAREGAON; 271409 - NER; 271410 - PANDHARKAWADA; 271411 - PUSAD; 271412 - RALEGAON; 271413 - UMARKHED; 271414 - WANI; 271415 - YAVATMAL; 271416 - ZARI",
    "Reporting manager": "vishvajit@openlinksfoundation.org"
  },
  {
    "id": "OLF-26-245",
    "Mobile": "8097711008",
    "Division": "Chhatrapati Sambhajinagar",
    "District": "Jalna",
    "Email": "yogeshubale.olf@gmail.com",
    "Designation": "Project Officer",
    "Location": "Jalna",
    "Reporting manager": "amol.r@openlinksfoundation.org",
    "Block": "",
    "Dept": "Program Implementation",
    "State": "Maharashtra",
    "Name": "Yogesh Ubale"
  },
  {
    "id": "OLF-26-247",
    "Dept": "Program Implementation",
    "State": "Chhattisgarh",
    "Name": "Mohd. Rahul Khan",
    "Designation": "Project Officer",
    "Block": "221608-GEEDAM; 221622-DANTEWADA",
    "Status": "Active",
    "Reporting manager": "amit.k@openlinksfoundation.org",
    "District": "Dantewada",
    "Division": "Bastar",
    "Location": "Dantewada",
    "Email": "rahulkhan.olf@gmail.com",
    "Mobile": "9991563686"
  },
  {
    "id": "OLF-26-248",
    "Location": "Nanded",
    "State": "Maharashtra",
    "Name": "Manoj A Pallewar",
    "Reporting manager": "ajay@openlinksfoundation.org",
    "Mobile": "7030108726",
    "Designation": "Project Officer",
    "District": "Nanded",
    "Dept": "Program Implementation",
    "Division": "Chhatrapati Sambhajinagar",
    "Email": "manojpallewar.olf@gmail.com"
  },
  {
    "id": "OLF-26-249",
    "State": "Maharashtra",
    "District": "",
    "Division": "Chhatrapati Sambhajinagar",
    "Name": "Chetan Shivram Dange",
    "Location": "Ch. Sambhaji Nagar",
    "Block": "",
    "Dept": "Program Implementation",
    "Reporting manager": "amol.r@openlinksfoundation.org",
    "Designation": "Project Officer",
    "Mobile": "8805667060",
    "Email": "chetandange.olf@gmail.com"
  },
  {
    "id": "OLF-26-252",
    "Designation": "Project Officer",
    "Dept": "Program Implementation",
    "Name": "Sachin Y Khobragade",
    "Email": "sachinkhobragade.olf@gmail.com",
    "State": "Maharashtra",
    "Mobile": "8329366477",
    "Division": "Pune",
    "District": "Pune",
    "Reporting manager": "manoj@openlinksfoundation.org",
    "Location": "Pune HO",
    "Block": "272501-AMBEGAON; 272507-JUNNAR; 272508-KHED; 272509-MAVAL; 272510-MULSHI; 272512-SHIRUR"
  },
  {
    "id": "OLF-26-253",
    "State": "Maharashtra",
    "Designation": "Project Officer",
    "Reporting manager": "amol.r@openlinksfoundation.org",
    "Dept": "Program Implementation",
    "Name": "Liladhar G Rothe",
    "Block": "272701-AMBAJOGAI; 272704-DHARUR; 272706-KAIJ; 272707-MAJALGAON; 272708-PARLI",
    "District": "Bid",
    "Division": "Chhatrapati Sambhajinagar",
    "Location": "Beed",
    "Mobile": "7218379013",
    "Email": "liladharrothe.olf@gmail.com"
  },
  {
    "id": "OLF-26-254",
    "Reporting manager": "nitesh.olf@gmail.com",
    "Dept": "Program Implementation",
    "State": "Maharashtra",
    "Name": "Mangesh S Ramteke",
    "District": "Chandrapur",
    "Designation": "Project Officer",
    "Division": "Nagpur",
    "Location": "Chndrapur",
    "Block": "271308-MUL; 271309-SINDEWAHI; 271310-NAGBHID; 271311-BRAMHAPURI; 271312-CHIMUR; 271313-SAOLI; 271314-POMBURNA",
    "Status": "Active",
    "Email": "mangeshramteke.olf@gmail.com",
    "Mobile": "9021827552"
  },
  {
    "id": "OLF-26-256",
    "Mobile": "7987456125",
    "Reporting manager": "abhijeet@openlinksfoundation.org",
    "Division": "Jabalpur",
    "District": "Seoni",
    "Email": "netrapal.olf@gmail.com",
    "Location": "Seoni",
    "Status": "Active",
    "Block": "234404-KURAI; 234406-LAKHNADON; 234407-GHANSORE; 234408-DHANORA",
    "State": "Madhya Pradesh",
    "Dept": "Program Implementation",
    "Designation": "Project Officer",
    "Name": "Netrapal Singh Katre"
  },
  {
    "id": "OLF-26-257",
    "Designation": "Project Officer",
    "Mobile": "8421337255",
    "Email": "swapnilbhovate.olf@gmail.com",
    "Block": "270902-KATOL; 270903-KALMESHWAR; 270905-KAMPTEE; 270911-UMRED; 270913-BHIWAPUR",
    "Location": "Nagpur",
    "Division": "Nagpur",
    "Name": "Swapnil S Bhovate",
    "State": "Maharashtra",
    "District": "Nagpur",
    "Reporting manager": "vishal@openlinksfoundation.org",
    "Dept": "Program Implementation"
  },
  {
    "id": "OLF-26-258",
    "District": "Washim",
    "Name": "Pratiksha A Bhagat",
    "Reporting manager": "raghunath@openlinksfoundation.org",
    "Division": "Amravati",
    "Dept": "Program Implementation",
    "State": "Maharashtra",
    "Block": "27060-KARANJA LAD; 27060-MALEGAON; 27060-MANGRULPIR; 27060-RISOD; 27060-WASHIM; 270604-MANORA",
    "Location": "Washim",
    "Mobile": "9881876916",
    "Designation": "Project Officer",
    "Email": "pratikshabhagat1.olf@gmail.com"
  },
  {
    "id": "OLF-26-259",
    "Block": "221504-DARBHA; 221517-BASTAR; 221523-TOKAPAL; 221524-LOHANDIGUDA; 221529-BAKAWAND; 221530-BASTANAR; 221533-JAGDALPUR; 221608-GEEDAM; 221615-KATEKALYAN; 221619-KUAKONDA; 221622-DANTEWADA; 222102-SUKMA; 222134-KONTA; 222135-CHHINDGARH",
    "District": "Bastar; Dantewada; Sukma",
    "Division": "Bastar",
    "Reporting manager": "jeetendra@openlinksfoundation.org",
    "Location": "Bastar",
    "Status": "Active",
    "State": "Chhattisgarh",
    "Email": "amit.k@openlinksfoundation.org",
    "Designation": "Program Manager",
    "Name": "Amit A Kundu",
    "Dept": "Program Implementation PM",
    "Mobile": "9479271152"
  },
  {
    "id": "OLF-26-260",
    "Location": "Thane",
    "Name": "Ghanshyam M Arya",
    "Designation": "Sr. Project Officer",
    "Dept": "Program Implementation",
    "State": "Maharashtra",
    "District": "Thane",
    "Division": "Konkan",
    "Reporting manager": "manik@openlinksfoundation.org",
    "Email": "ghanshyam.olf@gmail.com",
    "Mobile": "9769693738"
  },
  {
    "id": "OLF-26-262",
    "Dept": "Program Implementation PM",
    "Reporting manager": "vishal@openlinksfoundation.org",
    "Name": "Abhijeet L Vaidhay",
    "State": "Madhya Pradesh",
    "Block": "234401-SEONI; 234402-BARGHAT; 234403-KEOLARI; 234404-KURAI; 234405-CHHAPARA; 234406-LAKHNADON; 234407-GHANSORE; 234408-DHANORA; 234501-BALAGHAT; 234502-KIRNAPUR; 234503-KATANGI; 234504-KHAIRLANJI; 234505-PARASWADA; 234506-LAL BURRA; 234507-WARA SEONI; 234508-LANJI; 234509-BAIHAR; 234510-BIRSA",
    "Mobile": "9340564194",
    "Location": "Balaghat",
    "District": "Balaghat; Seoni",
    "Email": "abhijeet@openlinksfoundation.org",
    "Division": "Jabalpur",
    "Designation": "Program Manager",
    "Status": "Active"
  },
  {
    "id": "OLF-IN-26-004",
    "Location": "Pune HO",
    "Block": "",
    "Designation": "Program Implementation",
    "Mobile": "7588903131",
    "District": "",
    "State": "Maharashtra",
    "Division": "Pune",
    "Email": "shrisai.olf@gmail.com",
    "Name": "Shrisai Vijaykant Bandal",
    "Status": "Active",
    "Dept": "Program Implementation PM",
    "Reporting manager": "prashant@openlinksfoundation.org"
  },
  {
    "id": "OLF-IN-26-005",
    "Email": "ombhandwalkar.olf@gmail.com",
    "Reporting manager": "prashant@openlinksfoundation.org",
    "Location": "Pune HO",
    "Mobile": "9588602787",
    "Division": "Pune",
    "District": "",
    "Block": "",
    "Status": "Active",
    "Name": "Om S Bhandwalkar",
    "Dept": "Program Implementation",
    "State": "Maharashtra",
    "Designation": "Analyst - Program Insights"
  },
  {
    "id": "OLF_Visitor_01",
    "Name": "Guest 01",
    "Mobile": "9999999999",
    "Dept": "Program Implementation",
    "State": "Maharashtra",
    "Email": "anjalibisht.olf@gmail.com",
    "Location": "Pune HO",
    "Designation": "Guest",
    "Reporting manager": "Guest"
  }
];

  // State
  let activeView = "progress"; // 'progress' | 'smart-goals' | 'historical'
  let activeOrgView = "org"; // 'org' | 'program-impl' | 'itops' | 'prog-insights' | 'prod-enable' 
  let activeState = "MH"; // 'MH' | 'CH' | 'MP' | 'BR'
  let expandedDivisions = new Set(); // Set of division/track IDs that are expanded
  let searchQuery = "";
  let currentModalRoleId = null;
  let activeModalTab = "goals"; // 'goals' | 'role' | 'priority' | 'annexures'
  let isModalMaximized = false;
  let tabEditStates = {
    goals: false,
    role: false,
    priority: false,
    annexures: false
  };

  // Live staff dataset
  let liveEmployees = [...CACHED_PROGRAM_STAFF];
  let hasLiveFirestoreEmployees = false;
  let dynamicTree = null;

  // Role-Based Access Control (RBAC) Store
  // STRICTLY Admin-only by default. Custom editors persisted to Firestore and localStorage.
  const STORAGE_KEY_EDITORS = "olf_smart_goals_authorized_editors_v1";
  const STORAGE_KEY_HIERARCHY_CONFIG = "olf_smart_goals_hierarchy_config_v1";
  let authorizedEditors = new Set();
  let hierarchyAccessConfig = { dmCanEditPmPo: true, pmCanEditPo: true, revokedHierarchyEmails: [], manageEditorsAdmins: [] };
  let activeEditorsTab = "global";
  let globalEditorSearchQuery = "";
  let hierarchySearchQuery = "";
  let hierarchyRoleFilter = "all";
  let isAdminUser = false;
  let canManageEditors = false;
  let canEditUser = false;

  function normalizeEmailList(arr) {
    return Array.isArray(arr)
      ? [...new Set(arr.map(e => String(e || "").trim().toLowerCase()).filter(Boolean))]
      : [];
  }

  function normalizeHierarchyConfig(raw) {
    const src = (raw && typeof raw === "object") ? raw : {};
    return {
      dmCanEditPmPo: src.dmCanEditPmPo !== false,
      pmCanEditPo: src.pmCanEditPo !== false,
      revokedHierarchyEmails: normalizeEmailList(src.revokedHierarchyEmails),
      manageEditorsAdmins: normalizeEmailList(src.manageEditorsAdmins)
    };
  }

  function loadLocalHierarchyConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_HIERARCHY_CONFIG);
      if (raw) hierarchyAccessConfig = normalizeHierarchyConfig(JSON.parse(raw));
    } catch (e) {
      console.warn("[TeamPerformance] Could not load hierarchy config:", e);
    }
  }

  function saveLocalHierarchyConfig() {
    try {
      localStorage.setItem(STORAGE_KEY_HIERARCHY_CONFIG, JSON.stringify(hierarchyAccessConfig));
    } catch (e) {
      console.warn("[TeamPerformance] Could not save hierarchy config:", e);
    }
  }

  async function syncFirestoreHierarchyConfig() {
    if (window.SmartGoalsAccessConfig && typeof window.SmartGoalsAccessConfig.get === "function") {
      try {
        const cfg = await window.SmartGoalsAccessConfig.get();
        hierarchyAccessConfig = normalizeHierarchyConfig(cfg);
        saveLocalHierarchyConfig();
        await checkPermissions();
      } catch (e) {
        console.warn("[TeamPerformance] Could not sync Firestore hierarchy config:", e);
      }
    }
  }

  function loadLocalEditors() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_EDITORS);
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          authorizedEditors = new Set(list.map(e => String(e).trim().toLowerCase()).filter(Boolean));
        }
      }
    } catch (e) {
      console.warn("[TeamPerformance] Could not load authorized editors:", e);
    }
  }

  function saveLocalEditors() {
    try {
      localStorage.setItem(STORAGE_KEY_EDITORS, JSON.stringify([...authorizedEditors]));
    } catch (e) {
      console.warn("[TeamPerformance] Could not save authorized editors:", e);
    }
  }

  async function syncFirestoreEditors() {
    if (window.SmartGoalsEditors && typeof window.SmartGoalsEditors.list === "function") {
      try {
        const list = await window.SmartGoalsEditors.list();
        if (Array.isArray(list)) {
          authorizedEditors = new Set(list.map(e => String(e).trim().toLowerCase()).filter(Boolean));
          saveLocalEditors();
        }
      } catch (e) {
        console.warn("[TeamPerformance] Could not sync Firestore editors:", e);
      }
    }
  }

  function getCurrentSignedInUser() {
    let user = null;
    if (window.__olfUser && window.__olfUser.email) {
      user = {
        email: String(window.__olfUser.email).trim().toLowerCase(),
        role: window.__olfUser.role || "User"
      };
    } else {
      try {
        const sim = localStorage.getItem("olf_smart_goals_simulated_user");
        if (sim) user = JSON.parse(sim);
      } catch (e) {}
    }
    return user
      ? { email: String(user.email || "").trim().toLowerCase(), role: user.role || "User" }
      : { email: "", role: "User" };
  }

  async function checkPermissions() {
    const user = getCurrentSignedInUser();

    // 1. Is IT Admin?
    if (user.role === "Admin") {
      isAdminUser = true;
    } else if (typeof window.olfIsEmailAdmin === "function" && user.email) {
      try {
        isAdminUser = await window.olfIsEmailAdmin(user.email);
      } catch (e) {
        isAdminUser = false;
      }
    } else {
      isAdminUser = false;
    }

    // 2. Manage Editors Delegation & Global Edit Access:
    // IT Admin is always global + manage-editors. Delegates in manageEditorsAdmins can open
    // Manage Editors for normal global editors & DM/PM hierarchy, without full app Admin rights.
    const manageEditorsSet = new Set(normalizeEmailList(hierarchyAccessConfig.manageEditorsAdmins));
    canManageEditors = isAdminUser || Boolean(user.email && manageEditorsSet.has(user.email));

    if (isAdminUser || canManageEditors) {
      canEditUser = true;
    } else if (user.email && authorizedEditors.has(user.email)) {
      canEditUser = true;
    } else {
      canEditUser = false;
    }

    updateToolbarAdminUI();
    updateModalEditControlsVisibility();
  }

  function stripDivisionSuffix(id) {
    return String(id || "").trim().replace(/-(?:ch|mh|mp|br)-[a-z0-9_-]+$/i, "");
  }

  function isProgramManagerRole(emp) {
    if (!emp || !isProgramImplementation(emp) || isActualDivisionManager(emp)) return false;
    const desig = getEmpDesig(emp).toLowerCase();
    return desig.includes("program manager") || /\bpm\b/i.test(desig);
  }

  function isDescendantInReportingChain(targetEmp, managerEmp, poolIdx) {
    if (!targetEmp || !managerEmp) return false;
    const mgrId = String(managerEmp.id || "").trim().toLowerCase();
    const mgrEmail = getEmpEmail(managerEmp);
    const mgrName = getEmpName(managerEmp).toLowerCase();
    const visited = new Set();
    let curr = targetEmp;
    for (let depth = 0; depth < 10 && curr; depth++) {
      const ref = getEmpMgrRef(curr);
      if (!ref) return false;
      if ((mgrEmail && ref === mgrEmail) || (mgrName && ref === mgrName) || (mgrId && ref === mgrId)) {
        return true;
      }
      const nextMgr = poolIdx.activeByEmail.get(ref) || poolIdx.activeByName.get(ref) || null;
      if (!nextMgr) return false;
      const nextKey = nextMgr.id || getEmpEmail(nextMgr) || getEmpName(nextMgr).toLowerCase();
      if (visited.has(nextKey)) return false;
      visited.add(nextKey);
      if ((mgrId && String(nextMgr.id || "").trim().toLowerCase() === mgrId) || (mgrEmail && getEmpEmail(nextMgr) === mgrEmail)) {
        return true;
      }
      curr = nextMgr;
    }
    return false;
  }

  function canEditTarget(roleId) {
    // Global editors (IT Admin + Manage Editors) can edit any card across the organization
    if (isAdminUser || canEditUser) return true;

    const rawTarget = String(roleId || "").trim();
    if (!rawTarget) return false;

    const user = getCurrentSignedInUser();
    if (!user.email) return false;

    const strippedTarget = stripDivisionSuffix(rawTarget);
    const cleanTarget = rawTarget.toLowerCase();
    const cleanStripped = strippedTarget.toLowerCase();

    // Non-global users cannot edit Whole Org roles, State Lead, Vacant slots, DM structural IDs, or District cards
    if (
      OFFICIAL_ORGCHART_ROLE_IDS.has(cleanTarget) ||
      OFFICIAL_ORGCHART_ROLE_IDS.has(cleanStripped) ||
      cleanTarget === "statelead" ||
      cleanTarget.startsWith("vacant-") ||
      cleanTarget.startsWith("dm-") ||
      cleanTarget.startsWith("d-")
    ) {
      return false;
    }

    const poolIdx = buildPoolIndex();
    const currentEmp = poolIdx.activeByEmail.get(user.email) || null;
    if (!currentEmp || !isProgramImplementation(currentEmp)) return false;

    const currentEmpId = String(currentEmp.id || "").trim().toLowerCase();
    const currentEmpName = getEmpName(currentEmp).toLowerCase();
    const selfIds = new Set([currentEmpId, user.email].filter(Boolean));

    // Never allow editing own card without global edit permission
    if (selfIds.has(cleanTarget) || selfIds.has(cleanStripped)) return false;

    const targetEmp = poolIdx.byId.get(rawTarget) ||
      poolIdx.byId.get(strippedTarget) ||
      poolIdx.activeByEmail.get(cleanTarget) ||
      poolIdx.activeByEmail.get(cleanStripped) ||
      null;
    if (targetEmp && (!isActiveEmployee(targetEmp) || !isProgramImplementation(targetEmp))) return false;

    const matchesCurrentId = (candidateId) => {
      const c = String(candidateId || "").trim().toLowerCase();
      const s = stripDivisionSuffix(c).toLowerCase();
      return Boolean(c && (selfIds.has(c) || selfIds.has(s)));
    };
    const matchesTargetId = (candidateId) => {
      const c = String(candidateId || "").trim().toLowerCase();
      const s = stripDivisionSuffix(c).toLowerCase();
      return Boolean(c && (c === cleanTarget || c === cleanStripped || s === cleanTarget || s === cleanStripped));
    };

    const tree = dynamicTree || window.TEAM_PERFORMANCE_TREE || {};
    const allDivs = [
      ...(tree.mhDivisions || []),
      ...(tree.chDivisions || []),
      ...(tree.mpDivisions || []),
      ...(tree.brDivisions || [])
    ];

    const revokedSet = new Set((hierarchyAccessConfig.revokedHierarchyEmails || []).map(e => String(e || "").trim().toLowerCase()).filter(Boolean));

    const ownedDivs = allDivs.filter(div => {
      const divRoleId = String(div.divisionRoleId || "").trim();
      if (!divRoleId || /^vacant-/i.test(divRoleId)) return false;
      if (!isActualDivisionManager(currentEmp) && !/division\s*manager/i.test(div.divisionRole || "")) return false;
      return matchesCurrentId(divRoleId) ||
        (isActualDivisionManager(currentEmp) && currentEmpName && String(div.divisionLead || "").trim().toLowerCase() === currentEmpName);
    });

    const isDM = isActualDivisionManager(currentEmp) || ownedDivs.length > 0;
    if (isDM) {
      if (hierarchyAccessConfig.dmCanEditPmPo === false || revokedSet.has(user.email)) return false;
      // A DM cannot edit another DM card
      if (targetEmp && isActualDivisionManager(targetEmp)) return false;
      if (allDivs.some(div => matchesTargetId(div.divisionRoleId))) return false;

      for (const div of ownedDivs) {
        for (const pm of (div.pmColumns || [])) {
          if (matchesTargetId(pm.roleId) || matchesTargetId(pm.pmId)) return true;
          for (const dst of (pm.districts || [])) {
            for (const po of (dst.pos || [])) {
              if (matchesTargetId(po.roleId)) return true;
            }
          }
        }
      }
      if (targetEmp && isDescendantInReportingChain(targetEmp, currentEmp, poolIdx)) return true;
      return false;
    }

    const ownedPmCols = [];
    for (const div of allDivs) {
      for (const pm of (div.pmColumns || [])) {
        if (pm.isVacant) continue;
        if (
          matchesCurrentId(pm.roleId) ||
          matchesCurrentId(pm.pmId) ||
          (isProgramManagerRole(currentEmp) && currentEmpName && String(pm.name || "").trim().toLowerCase() === currentEmpName)
        ) {
          ownedPmCols.push(pm);
        }
      }
    }

    const isPM = isProgramManagerRole(currentEmp) || ownedPmCols.length > 0;
    if (isPM) {
      if (hierarchyAccessConfig.pmCanEditPo === false || revokedSet.has(user.email)) return false;
      // A PM can only edit POs under them — never DMs or PMs (including themselves)
      if (targetEmp && (isActualDivisionManager(targetEmp) || isProgramManagerRole(targetEmp))) return false;
      if (allDivs.some(div => matchesTargetId(div.divisionRoleId) || (div.pmColumns || []).some(pm => matchesTargetId(pm.roleId) || matchesTargetId(pm.pmId)))) {
        return false;
      }

      for (const pm of ownedPmCols) {
        for (const dst of (pm.districts || [])) {
          for (const po of (dst.pos || [])) {
            if (matchesTargetId(po.roleId)) return true;
          }
        }
      }
      if (targetEmp && isDescendantInReportingChain(targetEmp, currentEmp, poolIdx)) return true;
      return false;
    }

    return false;
  }

  function updateToolbarAdminUI() {
    const btn = document.getElementById("tpManageEditorsBtn");
    if (btn) {
      btn.style.display = canManageEditors ? "inline-flex" : "none";
    }
    const delegateWrap = document.getElementById("tpGrantManageEditorsWrap");
    if (delegateWrap) {
      delegateWrap.style.display = isAdminUser ? "flex" : "none";
    }
  }

  function updateModalEditControlsVisibility(roleIdOverride) {
    const targetId = roleIdOverride !== undefined ? roleIdOverride : currentModalRoleId;
    const canEdit = targetId ? canEditTarget(targetId) : canEditUser;

    const editGoalsBtn = document.getElementById("tpEditGoalsBtn");
    if (editGoalsBtn) editGoalsBtn.style.display = canEdit ? "inline-flex" : "none";

    const editRoleBtn = document.getElementById("tpEditRoleBtn");
    if (editRoleBtn) editRoleBtn.style.display = canEdit ? "inline-flex" : "none";

    const editPriorityBtn = document.getElementById("tpEditPriorityBtn");
    if (editPriorityBtn) editPriorityBtn.style.display = canEdit ? "inline-flex" : "none";

    const editAnnexuresBtn = document.getElementById("tpEditAnnexuresBtn");
    if (editAnnexuresBtn) editAnnexuresBtn.style.display = canEdit ? "inline-flex" : "none";

    if (!canEdit) {
      const modal = document.getElementById("tpModal");
      if (modal) {
        toggleEditGoals(false);
        toggleEditRole(false);
        toggleEditPriority(false);
        toggleEditAnnexures(false);
      }
    }
  }

  function getHierarchyManagerEntries() {
    const poolIdx = buildPoolIndex();
    const activeProgStaff = poolIdx.active.filter(isProgramImplementation);
    const revokedSet = new Set((hierarchyAccessConfig.revokedHierarchyEmails || []).map(e => String(e || "").trim().toLowerCase()).filter(Boolean));
    const byEmail = new Map();

    const toStateCode = (val) => {
      const s = String(val || "").trim();
      const l = s.toLowerCase();
      if (l.includes("maha")) return "MH";
      if (l.includes("chhatt")) return "CH";
      if (l.includes("madhya")) return "MP";
      if (l.includes("bihar")) return "BR";
      return s;
    };

    const addEntry = (emp, roleBadge, scopeOverride) => {
      if (!emp || !isActiveEmployee(emp)) return;
      const email = getEmpEmail(emp);
      if (!email) return;
      const existing = byEmail.get(email);
      if (existing && existing.roleBadge === "DM" && roleBadge !== "DM") return;
      const stateCode = toStateCode(emp.State);
      const scopeParts = [emp.Division, stateCode].map(v => String(v || "").trim()).filter(Boolean);
      const scopeLabel = scopeOverride || scopeParts.join(" · ") || "Program Implementation";
      const isIndividuallyRevoked = revokedSet.has(email);
      const isTierDisabled = roleBadge === "DM"
        ? hierarchyAccessConfig.dmCanEditPmPo === false
        : hierarchyAccessConfig.pmCanEditPo === false;
      byEmail.set(email, {
        name: getEmpName(emp) || email,
        email,
        roleBadge,
        scopeLabel,
        stateFull: String(emp.State || "").trim(),
        isIndividuallyRevoked,
        isTierDisabled
      });
    };

    activeProgStaff.forEach(emp => {
      if (isActualDivisionManager(emp)) addEntry(emp, "DM");
      else if (isProgramManagerRole(emp)) addEntry(emp, "PM");
    });

    const tree = dynamicTree || window.TEAM_PERFORMANCE_TREE || {};
    const allDivs = [
      ...(tree.mhDivisions || []),
      ...(tree.chDivisions || []),
      ...(tree.mpDivisions || []),
      ...(tree.brDivisions || [])
    ];
    allDivs.forEach(div => {
      const divScope = [div.divisionTitle, div.state].filter(Boolean).join(" · ");
      const divId = String(div.divisionRoleId || "").trim();
      if (divId && !/^vacant-/i.test(divId)) {
        const dmEmp = poolIdx.byId.get(divId) ||
          (div.divisionLead ? poolIdx.activeByName.get(String(div.divisionLead).trim().toLowerCase()) : null);
        if (dmEmp && isActiveEmployee(dmEmp) && (/division\s*manager/i.test(div.divisionRole || "") || isActualDivisionManager(dmEmp))) {
          addEntry(dmEmp, "DM", divScope);
        }
      }
      (div.pmColumns || []).forEach(pm => {
        if (!pm || pm.isVacant) return;
        const rawPmId = stripDivisionSuffix(pm.roleId || pm.pmId);
        const pmEmp = (rawPmId ? poolIdx.byId.get(rawPmId) : null) ||
          (pm.name ? poolIdx.activeByName.get(String(pm.name).trim().toLowerCase()) : null);
        if (pmEmp && isActiveEmployee(pmEmp) && !/\bcoo\b|state\s*lead/i.test(getEmpDesig(pmEmp))) {
          addEntry(pmEmp, isActualDivisionManager(pmEmp) ? "DM" : "PM", divScope);
        }
      });
    });

    return [...byEmail.values()].sort((a, b) => {
      if (a.roleBadge !== b.roleBadge) return a.roleBadge === "DM" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }

  function syncHierarchyFilterButtons() {
    const map = [
      ["tpHierFilterAll", "all"],
      ["tpHierFilterDM", "DM"],
      ["tpHierFilterPM", "PM"],
      ["tpHierFilterRevoked", "revoked"]
    ];
    map.forEach(([id, key]) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      const active = hierarchyRoleFilter === key;
      btn.classList.toggle("active", active);
      if (typeof btn.setAttribute === "function") {
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      }
    });
  }

  function renderHierarchyEditorsList() {
    const dmToggle = document.getElementById("tpToggleDmEdit");
    if (dmToggle) dmToggle.checked = hierarchyAccessConfig.dmCanEditPmPo !== false;
    const pmToggle = document.getElementById("tpTogglePmEdit");
    if (pmToggle) pmToggle.checked = hierarchyAccessConfig.pmCanEditPo !== false;

    const clearBtn = document.getElementById("tpHierarchySearchClear");
    if (clearBtn) clearBtn.style.display = hierarchySearchQuery ? "inline-flex" : "none";
    syncHierarchyFilterButtons();

    const container = document.getElementById("tpHierarchyEditorsList");
    const countEl = document.getElementById("tpHierarchyActiveCount");
    const tabCountEl = document.getElementById("tpHierarchyTabCount");
    const entries = getHierarchyManagerEntries();
    const activeCount = entries.filter(e => !e.isIndividuallyRevoked && !e.isTierDisabled).length;
    const revokedCount = entries.filter(e => e.isIndividuallyRevoked).length;
    const tierOffCount = entries.filter(e => !e.isIndividuallyRevoked && e.isTierDisabled).length;

    if (tabCountEl) tabCountEl.textContent = String(entries.length);
    if (countEl) {
      countEl.textContent = tierOffCount > 0
        ? `${activeCount} active · ${revokedCount} revoked · ${tierOffCount} tier off`
        : `${activeCount} active · ${revokedCount} revoked`;
    }
    if (!container) return;

    const q = hierarchySearchQuery.toLowerCase();
    const filtered = entries.filter(entry => {
      if (hierarchyRoleFilter === "DM" && entry.roleBadge !== "DM") return false;
      if (hierarchyRoleFilter === "PM" && entry.roleBadge !== "PM") return false;
      if (hierarchyRoleFilter === "revoked" && !entry.isIndividuallyRevoked) return false;
      if (q) {
        const hay = `${entry.name} ${entry.email} ${entry.scopeLabel} ${entry.stateFull || ""} ${entry.roleBadge}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      const emptyMsg = entries.length === 0
        ? "No active Division Managers or Program Managers found."
        : "No matching Division Managers or Program Managers found.";
      container.innerHTML = `<div class="tp-empty-editors">${emptyMsg}</div>`;
      return;
    }

    container.innerHTML = filtered.map(entry => {
      const initials = (entry.name.split(/\s+/).map(p => p[0]).join("").substring(0, 2) || entry.roleBadge).toUpperCase();
      const badgeClass = entry.roleBadge === "DM"
        ? "tp-hierarchy-role-badge tp-hierarchy-role-badge--dm"
        : "tp-hierarchy-role-badge tp-hierarchy-role-badge--pm";
      const scopePrefix = entry.roleBadge === "DM" ? "Edits PMs & POs" : "Edits POs";
      const scopeText = `${scopePrefix} · ${entry.scopeLabel}`;
      let statusHtml = `<span class="tp-hierarchy-status tp-hierarchy-status-active">Active</span>`;
      if (entry.isIndividuallyRevoked) {
        statusHtml = `<span class="tp-hierarchy-status tp-hierarchy-status-revoked">Revoked</span>`;
      } else if (entry.isTierDisabled) {
        statusHtml = `<span class="tp-hierarchy-status tp-hierarchy-status-disabled">Disabled by tier rule</span>`;
      }
      const actionBtn = entry.isIndividuallyRevoked
        ? `<button type="button" class="tp-btn-restore" onclick="window.TeamPerformance.restoreHierarchyAccess('${escAttrJs(entry.email)}')" title="Restore hierarchy edit access">Restore</button>`
        : `<button type="button" class="tp-btn-revoke" onclick="window.TeamPerformance.revokeHierarchyAccess('${escAttrJs(entry.email)}')" title="Revoke hierarchy edit access">Revoke</button>`;
      return `
        <div class="tp-editor-item">
          <div class="tp-editor-item-left">
            <div class="tp-editor-avatar">${esc(initials)}</div>
            <div class="tp-editor-info">
              <div class="tp-editor-name">${esc(entry.name)} <span class="${badgeClass}">${esc(entry.roleBadge)}</span> <span style="font-size:11px; font-weight:normal; color:#64748B;">&middot; ${esc(scopeText)}</span></div>
              <div class="tp-editor-email">${esc(entry.email)}</div>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            ${statusHtml}
            ${actionBtn}
          </div>
        </div>
      `;
    }).join("");
  }

  function resetEditorsModalScrollTop() {
    const bodyEl = document.querySelector("#tpEditorsModal .tp-modal-body");
    if (bodyEl) bodyEl.scrollTop = 0;
  }

  function switchEditorsTab(tab) {
    const nextTab = tab === "hierarchy" ? "hierarchy" : "global";
    activeEditorsTab = nextTab;

    const tabGlobal = document.getElementById("tpEditorsTabGlobal");
    const tabHierarchy = document.getElementById("tpEditorsTabHierarchy");
    const paneGlobal = document.getElementById("tpEditorsPaneGlobal");
    const paneHierarchy = document.getElementById("tpEditorsPaneHierarchy");

    if (tabGlobal) {
      tabGlobal.classList.toggle("active", nextTab === "global");
      if (typeof tabGlobal.setAttribute === "function") tabGlobal.setAttribute("aria-selected", nextTab === "global" ? "true" : "false");
    }
    if (tabHierarchy) {
      tabHierarchy.classList.toggle("active", nextTab === "hierarchy");
      if (typeof tabHierarchy.setAttribute === "function") tabHierarchy.setAttribute("aria-selected", nextTab === "hierarchy" ? "true" : "false");
    }
    if (paneGlobal) paneGlobal.style.display = nextTab === "global" ? "block" : "none";
    if (paneHierarchy) paneHierarchy.style.display = nextTab === "hierarchy" ? "block" : "none";

    resetEditorsModalScrollTop();
    renderEditorsList();
    renderHierarchyEditorsList();
  }

  function onGlobalEditorSearch(val) {
    globalEditorSearchQuery = String(val || "").trim();
    renderEditorsList();
  }

  function onHierarchySearch(val) {
    hierarchySearchQuery = String(val || "").trim();
    const clearBtn = document.getElementById("tpHierarchySearchClear");
    if (clearBtn) clearBtn.style.display = hierarchySearchQuery ? "inline-flex" : "none";
    renderHierarchyEditorsList();
  }

  function clearHierarchySearch() {
    hierarchySearchQuery = "";
    const input = document.getElementById("tpHierarchySearch");
    if (input) {
      input.value = "";
      if (typeof input.focus === "function") input.focus();
    }
    const clearBtn = document.getElementById("tpHierarchySearchClear");
    if (clearBtn) clearBtn.style.display = "none";
    renderHierarchyEditorsList();
  }

  function setHierarchyFilter(filter) {
    const allowed = new Set(["all", "DM", "PM", "revoked"]);
    hierarchyRoleFilter = allowed.has(filter) ? filter : "all";
    syncHierarchyFilterButtons();
    renderHierarchyEditorsList();
  }

  async function updateHierarchyAccessConfig(nextConfig, successMsg) {
    if (!canManageEditors) {
      toast("Access restricted: Only Administrators or Manage Editors delegates can manage hierarchy permissions.", "error");
      return false;
    }
    const prevConfig = normalizeHierarchyConfig(hierarchyAccessConfig);
    hierarchyAccessConfig = normalizeHierarchyConfig(nextConfig);
    saveLocalHierarchyConfig();
    renderHierarchyEditorsList();
    updateModalEditControlsVisibility();

    if (window.SmartGoalsAccessConfig && typeof window.SmartGoalsAccessConfig.save === "function") {
      try {
        await window.SmartGoalsAccessConfig.save(hierarchyAccessConfig);
      } catch (e) {
        console.error("[TeamPerformance] Failed to save hierarchy access config:", e);
        hierarchyAccessConfig = prevConfig;
        saveLocalHierarchyConfig();
        renderHierarchyEditorsList();
        updateModalEditControlsVisibility();
        toast("Failed to save hierarchy access settings to cloud: " + ((e && e.message) || "Please try again."), "error");
        return false;
      }
    }
    if (successMsg) toast(successMsg);
    return true;
  }

  async function updateManageEditorsAdmins(nextEmails, successMsg) {
    if (!isAdminUser) {
      toast("Access restricted: Only IT Administrators can grant or remove 'Can Manage Editors' access.", "error");
      return false;
    }
    const prevConfig = normalizeHierarchyConfig(hierarchyAccessConfig);
    const cleaned = normalizeEmailList(nextEmails);
    hierarchyAccessConfig = normalizeHierarchyConfig({
      ...hierarchyAccessConfig,
      manageEditorsAdmins: cleaned
    });
    saveLocalHierarchyConfig();
    renderEditorsList();
    await checkPermissions();

    if (window.SmartGoalsAccessConfig && typeof window.SmartGoalsAccessConfig.save === "function") {
      try {
        await window.SmartGoalsAccessConfig.save({ manageEditorsAdmins: cleaned });
      } catch (e) {
        console.error("[TeamPerformance] Failed to save Manage Editors delegates:", e);
        hierarchyAccessConfig = prevConfig;
        saveLocalHierarchyConfig();
        renderEditorsList();
        await checkPermissions();
        toast("Failed to update 'Can Manage Editors' permission in cloud: " + ((e && e.message) || "Please try again."), "error");
        return false;
      }
    }
    if (successMsg) toast(successMsg);
    return true;
  }

  async function toggleManageEditorsDelegate(email) {
    if (!isAdminUser) {
      toast("Access restricted: Only IT Administrators can grant or remove 'Can Manage Editors' access.", "error");
      return false;
    }
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail) return false;
    const set = new Set(normalizeEmailList(hierarchyAccessConfig.manageEditorsAdmins));
    const willAllow = !set.has(cleanEmail);
    if (willAllow) set.add(cleanEmail);
    else set.delete(cleanEmail);
    return updateManageEditorsAdmins(
      [...set],
      willAllow ? `Granted 'Can Manage Editors' access to ${cleanEmail}` : `Removed 'Can Manage Editors' access from ${cleanEmail}`
    );
  }

  async function toggleHierarchyRule(tier, enabled) {
    const key = String(tier || "").trim().toLowerCase();
    const isOn = Boolean(enabled);
    if (key === "dm") {
      return updateHierarchyAccessConfig(
        { ...hierarchyAccessConfig, dmCanEditPmPo: isOn },
        isOn ? "DM hierarchy edit access enabled." : "DM hierarchy edit access disabled."
      );
    }
    if (key === "pm") {
      return updateHierarchyAccessConfig(
        { ...hierarchyAccessConfig, pmCanEditPo: isOn },
        isOn ? "PM hierarchy edit access enabled." : "PM hierarchy edit access disabled."
      );
    }
    return false;
  }

  async function revokeHierarchyAccess(email) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail) return false;
    const set = new Set(hierarchyAccessConfig.revokedHierarchyEmails || []);
    set.add(cleanEmail);
    return updateHierarchyAccessConfig(
      { ...hierarchyAccessConfig, revokedHierarchyEmails: [...set] },
      `Revoked hierarchy edit access for ${cleanEmail}`
    );
  }

  async function restoreHierarchyAccess(email) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail) return false;
    const set = new Set(hierarchyAccessConfig.revokedHierarchyEmails || []);
    set.delete(cleanEmail);
    return updateHierarchyAccessConfig(
      { ...hierarchyAccessConfig, revokedHierarchyEmails: [...set] },
      `Restored hierarchy edit access for ${cleanEmail}`
    );
  }

  async function openEditorsModal() {
    if (!canManageEditors) {
      toast("Access restricted: Only Administrators or Manage Editors delegates can manage editors.", "error");
      return;
    }
    const modal = document.getElementById("tpEditorsModal");
    if (modal) {
      modal.style.display = "flex";
      modal.classList.add("open");
      lockBackgroundScroll();
      resetEditorsModalScrollTop();
      const delegateWrap = document.getElementById("tpGrantManageEditorsWrap");
      if (delegateWrap) delegateWrap.style.display = isAdminUser ? "flex" : "none";
      const delegateChk = document.getElementById("tpGrantManageEditorsChk");
      if (delegateChk) delegateChk.checked = false;
      switchEditorsTab(activeEditorsTab || "global");
      populateStaffEmailDropdown();
      const focusTarget = activeEditorsTab === "hierarchy"
        ? (document.getElementById("tpHierarchySearch") || document.getElementById("tpEditorsTabHierarchy"))
        : document.getElementById("tpNewEditorEmail");
      if (focusTarget && typeof focusTarget.focus === "function") {
        setTimeout(() => focusTarget.focus(), 0);
      }
      await Promise.all([syncFirestoreEditors(), syncFirestoreHierarchyConfig()]);
      await checkPermissions();
      renderEditorsList();
      renderHierarchyEditorsList();
    }
  }

  function closeEditorsModal() {
    const modal = document.getElementById("tpEditorsModal");
    if (modal) {
      modal.classList.remove("open");
      modal.style.display = "none";
      unlockBackgroundScroll();
    }
  }

  function populateStaffEmailDropdown() {
    const dl = document.getElementById("tpStaffEmailList");
    if (!dl) return;
    const staff = (liveEmployees && liveEmployees.length ? liveEmployees : CACHED_PROGRAM_STAFF).filter(isActiveEmployee);
    let html = "";
    staff.forEach(s => {
      const email = String(s.Email || "").trim().toLowerCase();
      if (email) {
        html += `<option value="${esc(email)}">${esc(s.Name || "")} (${esc(s.Designation || "Staff")})</option>`;
      }
    });
    dl.innerHTML = html;
  }

  function renderEditorsList() {
    const container = document.getElementById("tpEditorsList");
    const countEl = document.getElementById("tpEditorsCount");
    const tabCountEl = document.getElementById("tpGlobalTabCount");

    const list = [...authorizedEditors];
    if (countEl) countEl.textContent = list.length;
    if (tabCountEl) tabCountEl.textContent = String(list.length);
    if (!container) return;

    if (list.length === 0) {
      container.innerHTML = `<div class="tp-empty-editors">No custom editors assigned. Only IT Admins currently have edit access.</div>`;
      return;
    }

    const q = globalEditorSearchQuery.toLowerCase();
    const mapped = list.map(email => {
      const emp = (liveEmployees || []).find(e => (e.Email || "").trim().toLowerCase() === email);
      const name = emp ? emp.Name : email.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, c => c.toUpperCase());
      const roleText = emp ? (emp.Designation || "Editor") : "Authorized Editor";
      return { email, name, roleText };
    }).filter(item => {
      if (!q) return true;
      return `${item.name} ${item.roleText} ${item.email}`.toLowerCase().includes(q);
    });

    if (mapped.length === 0) {
      container.innerHTML = `<div class="tp-empty-editors">No matching global editors found.</div>`;
      return;
    }

    const manageEditorsSet = new Set(normalizeEmailList(hierarchyAccessConfig.manageEditorsAdmins));
    let html = "";
    mapped.forEach(({ email, name, roleText }) => {
      const initials = (name.split(/\s+/).map(p => p[0]).join("").substring(0, 2) || "ED").toUpperCase();
      const isDelegate = manageEditorsSet.has(email);
      const delegateBadge = isDelegate ? ` <span class="tp-delegate-badge">Can Manage Editors</span>` : "";
      const delegateBtn = isAdminUser
        ? `<button type="button" class="tp-btn-delegate${isDelegate ? " tp-btn-delegate--active" : ""}" onclick="window.TeamPerformance.toggleManageEditorsDelegate('${escAttrJs(email)}')" title="${isDelegate ? "Remove Can Manage Editors access" : "Allow this editor to manage editors"}">${isDelegate ? "Remove Manage" : "Allow Manage"}</button>`
        : "";

      html += `
        <div class="tp-editor-item">
          <div class="tp-editor-item-left">
            <div class="tp-editor-avatar">${esc(initials)}</div>
            <div class="tp-editor-info">
              <div class="tp-editor-name">${esc(name)} <span style="font-size:11px; font-weight:normal; color:#64748B;">&middot; ${esc(roleText)}</span>${delegateBadge}</div>
              <div class="tp-editor-email">${esc(email)}</div>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            ${delegateBtn}
            <button type="button" class="tp-btn-revoke" onclick="window.TeamPerformance.revokeEditorAccess('${escAttrJs(email)}')" title="Revoke edit access">
              Revoke
            </button>
          </div>
        </div>
      `;
    });

    container.innerHTML = html;
  }

  async function grantEditorAccess() {
    if (!canManageEditors) {
      toast("Access restricted: Only Administrators or Manage Editors delegates can grant permissions.", "error");
      return;
    }
    const input = document.getElementById("tpNewEditorEmail");
    if (!input) return;
    const email = String(input.value || "").trim().toLowerCase();
    const delegateChk = document.getElementById("tpGrantManageEditorsChk");
    const wantDelegate = Boolean(isAdminUser && delegateChk && delegateChk.checked);

    if (!email || !email.includes("@")) {
      toast("Please enter a valid employee email address.", "error");
      return;
    }

    if (authorizedEditors.has(email)) {
      toast(`${email} is already an authorized editor.`, "info");
      input.value = "";
      if (delegateChk) delegateChk.checked = false;
      return;
    }

    authorizedEditors.add(email);
    saveLocalEditors();
    input.value = "";
    if (delegateChk) delegateChk.checked = false;
    renderEditorsList();
    toast(`Edit access granted to ${email}`);

    if (window.SmartGoalsEditors && typeof window.SmartGoalsEditors.add === "function") {
      try {
        await window.SmartGoalsEditors.add(email);
      } catch (e) {
        console.warn("[TeamPerformance] Could not persist editor to Firestore:", e);
      }
    }

    if (wantDelegate) {
      await updateManageEditorsAdmins([...(hierarchyAccessConfig.manageEditorsAdmins || []), email]);
    } else {
      await checkPermissions();
    }
  }

  async function revokeEditorAccess(email) {
    if (!canManageEditors) {
      toast("Access restricted: Only Administrators or Manage Editors delegates can revoke permissions.", "error");
      return;
    }
    const cleanEmail = String(email || "").trim().toLowerCase();
    const manageEditorsSet = new Set(normalizeEmailList(hierarchyAccessConfig.manageEditorsAdmins));
    if (!isAdminUser && manageEditorsSet.has(cleanEmail)) {
      toast("Only IT Administrators can revoke an editor who has 'Can Manage Editors' access.", "error");
      return;
    }
    if (!authorizedEditors.has(cleanEmail)) return;

    authorizedEditors.delete(cleanEmail);
    saveLocalEditors();
    renderEditorsList();
    toast(`Revoked edit access for ${cleanEmail}`);

    if (window.SmartGoalsEditors && typeof window.SmartGoalsEditors.remove === "function") {
      try {
        await window.SmartGoalsEditors.remove(cleanEmail);
      } catch (e) {
        console.warn("[TeamPerformance] Could not remove editor from Firestore:", e);
      }
    }

    if (isAdminUser && manageEditorsSet.has(cleanEmail)) {
      manageEditorsSet.delete(cleanEmail);
      await updateManageEditorsAdmins([...manageEditorsSet]);
    } else {
      await checkPermissions();
    }
  }


  // Persistent Custom Data Store
  // Shape: { [roleId]: { goals?: [], role?: string, resp?: [], priority?: [], annexures?: [] } }
  let customData = {};

  // Official 20 roles from OLF_OrgChart_03Aug_update.html (via window.OLF_ORGCHART_DATA.roles).
  // All other roles/employees open blank unless saved in customData; TEAM_PERFORMANCE_ROLES is intentionally ignored.
  const OFFICIAL_ORGCHART_ROLE_IDS = new Set([
    "ceo", "cos", "coo", "state-head", "prog-mgr", "prog-gov",
    "prod-enable", "prog-insights", "team-dev", "finance",
    "platform", "itops", "head-partnership", "lead-partnership",
    "partnership-mgr", "community", "events-mgr", "marketing-mgr",
    "strategy", "software-dev"
  ]);

  let officialOrgRoles = {};
  let originalTemplateSnapshot = {};
  try {
    const srcRoles = (window.OLF_ORGCHART_DATA && window.OLF_ORGCHART_DATA.roles) || {};
    for (const id of OFFICIAL_ORGCHART_ROLE_IDS) {
      if (srcRoles[id]) {
        officialOrgRoles[id] = JSON.parse(JSON.stringify(srcRoles[id]));
      }
    }
    originalTemplateSnapshot = JSON.parse(JSON.stringify(officialOrgRoles));
  } catch (e) {
    console.warn("[TeamPerformance] Could not snapshot official orgchart roles:", e);
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) customData = JSON.parse(raw);
  } catch (e) {
    console.warn("[TeamPerformance] Could not load custom data from localStorage:", e);
  }

  const DISTRICT_RENAMES = {
    "bid": "Beed",
    "raigarh mh": "Raigad",
    "thane-zp": "Thane",
    "thane - kdmc": "Thane",
    "nagpur - atc": "Nagpur",
    "amravati - mc": "Amravati",
    "nashik - mc": "Nashik",
    "sangli - mc": "Sangli",
    "pimpri chinchwad": "Pune",
    "pimpri chinchwad - mc": "Pune",
    "pune - mc": "Pune"
  };

  function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
  }

  function slugify(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function tidyDistrict(name) {
    let trimmed = String(name || "").trim().replace(/\s*[-–]?\s*(MC|ATC|KDMC|ZP|KD)$/i, "").trim();
    if (DISTRICT_RENAMES[trimmed.toLowerCase()]) trimmed = DISTRICT_RENAMES[trimmed.toLowerCase()];
    return trimmed;
  }

  function splitMulti(val) {
    return String(val || "").split(/[;\r\n]/).map(s => s.trim()).filter(Boolean);
  }

  function shortDesignation(desig) {
    if (!desig) return "PO";
    if (/sr\.\s*project\s*officer/i.test(desig)) return "Sr. PO";
    if (/project\s*officer/i.test(desig)) return "PO";
    if (/analyst/i.test(desig)) return "Analyst";
    if (/communications\s*manager/i.test(desig)) return "Comm. Mgr";
    if (/associate\s*program\s*manager/i.test(desig)) return "Assoc. PM";
    if (/program\s*manager/i.test(desig)) return "PM";
    if (/division\s*manager/i.test(desig)) return "Div. Mgr";
    if (/coo/i.test(desig)) return "COO";
    return desig;
  }

  function getPool() {
    return (liveEmployees && liveEmployees.length) ? liveEmployees : (CACHED_PROGRAM_STAFF || []);
  }

  function getEmpEmail(emp) {
    return normalizeEmail(emp && (emp.Email ?? emp.email));
  }

  function getEmpName(emp) {
    return String((emp && (emp.Name ?? emp.name)) || "").trim();
  }

  function getEmpDesig(emp) {
    return String((emp && (emp.Designation ?? emp.designation)) || "").trim();
  }

  function getEmpDept(emp) {
    return String((emp && (emp.Dept ?? emp.Department ?? emp.department)) || "").trim();
  }

  function getEmpMgrRef(emp) {
    return String(
      (emp && (emp["Reporting manager"] ?? emp["Reporting Manager"] ?? emp.reportingManager ?? emp.ReportingManager)) || ""
    ).trim().toLowerCase();
  }

  function isActiveEmployee(emp) {
    if (!emp) return false;
    if (emp.active === false || emp.isActive === false) return false;
    const s = String(
      emp.Status ?? emp["Employee status"] ?? emp.status ?? emp["Employee Status"] ?? emp.employeeStatus ?? ""
    ).trim().toLowerCase();
    return s !== "inactive" && s !== "disabled" && s !== "resigned" && s !== "left" && s !== "terminated" && s !== "exited";
  }

  function buildPoolIndex(poolInput) {
    const pool = poolInput || getPool();
    const active = [];
    const inactive = [];
    const activeByEmail = new Map();
    const activeByName = new Map();
    const inactiveByEmail = new Map();
    const inactiveByName = new Map();
    const byId = new Map();

    for (const emp of pool) {
      if (!emp) continue;
      if (emp.id) byId.set(emp.id, emp);
      const em = getEmpEmail(emp);
      const nm = getEmpName(emp).toLowerCase();
      if (isActiveEmployee(emp)) {
        active.push(emp);
        if (em && !activeByEmail.has(em)) activeByEmail.set(em, emp);
        if (nm && !activeByName.has(nm)) activeByName.set(nm, emp);
      } else {
        inactive.push(emp);
        if (em && !inactiveByEmail.has(em)) inactiveByEmail.set(em, emp);
        if (nm && !inactiveByName.has(nm)) inactiveByName.set(nm, emp);
      }
    }
    return { pool, active, inactive, activeByEmail, activeByName, inactiveByEmail, inactiveByName, byId };
  }

  function getActiveReporteesFor(refs, idx) {
    const poolIdx = idx || buildPoolIndex();
    const refSet = new Set(
      (Array.isArray(refs) ? refs : [refs])
        .map(r => String(r || "").trim().toLowerCase())
        .filter(Boolean)
    );
    if (!refSet.size) return [];
    return poolIdx.active.filter(e => refSet.has(getEmpMgrRef(e)));
  }

  function isActualDivisionManager(emp) {
    if (!emp) return false;
    const desig = getEmpDesig(emp).toLowerCase();
    const dept = getEmpDept(emp).toLowerCase();
    return desig.includes("division manager") || (desig.includes("manager") && dept.includes("div"));
  }

  function isProgramImplementation(emp) {
    return /program\s*implementation/i.test(getEmpDept(emp));
  }

  function resolveManagerName(staffMember, defaultManager) {
    if (!staffMember) return defaultManager || "Leadership";
    const mgrVal = staffMember["Reporting manager"] || staffMember["Reporting Manager"] || staffMember.reportingManager || staffMember.ReportingManager;
    if (!mgrVal) return defaultManager || "Leadership";

    const sVal = String(mgrVal).trim();
    if (!sVal || sVal.toLowerCase() === "guest") return defaultManager || "Leadership";

    const normRef = sVal.toLowerCase();
    const pool = getPool();
    const activeMatch = pool.find(e => isActiveEmployee(e) && (getEmpEmail(e) === normRef || getEmpName(e).toLowerCase() === normRef));
    if (activeMatch) return getEmpName(activeMatch) || sVal;

    const inactiveMatch = pool.find(e => !isActiveEmployee(e) && (getEmpEmail(e) === normRef || getEmpName(e).toLowerCase() === normRef));
    if (inactiveMatch) return "Vacant (Interim)";

    if (!sVal.includes("@") && sVal.length > 1) {
      return sVal;
    }

    if (!hasLiveFirestoreEmployees) {
      if (normRef.includes("prashant")) return "Prashant Patil";
      if (normRef.includes("priyanshi")) return "Priyanshi Arora";
      if (normRef.includes("vaidehi")) return "Vaidehi M Shhalu";
      if (normRef.includes("sowmya")) return "Sowmya Srinivasan";
      if (normRef.includes("craig")) return "Craig H Dsouza";
      if (normRef.includes("bharat")) return "Bharat Sinha";
      if (normRef.includes("vishvajit")) return "Vishvajit G Pawar";
      if (normRef.includes("manoj")) return "Manoj C Girase";
      if (normRef.includes("vishal")) return "Vishal J Dahat";
      if (normRef.includes("amol.k")) return "Amol Kukade";
      if (normRef.includes("shrikant")) return "Shrikant S Sawant";
      if (normRef.includes("jeetendra")) return "Jeetendra Singh";
      if (normRef.includes("sanjay")) return "Sanjay Sharma";
      if (normRef.includes("rahul")) return "Rahul S Patil";
      if (normRef.includes("raghunath")) return "Raghunath Wankhade";
      if (normRef.includes("mohan")) return "Mohan Suralkar";
      if (normRef.includes("somnath")) return "Somnath Swami";
      if (normRef.includes("abhijeet")) return "Abhijeet L Vaidhay";
    }

    return defaultManager || sVal;
  }

  // --- Dynamic Tree Construction (100% Data-Driven Hierarchy) ---

  function buildOperationalTree(staffList) {
    const fullPool = (staffList && staffList.length ? staffList : CACHED_PROGRAM_STAFF);
    const poolIdx = buildPoolIndex(fullPool);
    const activeStaff = poolIdx.active.filter(isProgramImplementation);

    const byEmail = new Map();
    const byName = new Map();
    const byId = new Map();
    activeStaff.forEach(s => {
      const em = getEmpEmail(s);
      const nm = getEmpName(s).toLowerCase();
      if (em) byEmail.set(em, s);
      if (nm && !byName.has(nm)) byName.set(nm, s);
      if (s.id) byId.set(s.id, s);
    });

    function findMgrEntry(mgrRef) {
      if (!mgrRef) return null;
      const activeMgr = byEmail.get(mgrRef) || byName.get(mgrRef) || poolIdx.activeByEmail.get(mgrRef) || poolIdx.activeByName.get(mgrRef);
      if (activeMgr) return { emp: activeMgr, isVacant: false };
      const inactiveMgr = poolIdx.inactiveByEmail.get(mgrRef) || poolIdx.inactiveByName.get(mgrRef);
      if (inactiveMgr) return { emp: inactiveMgr, isVacant: true };
      return null;
    }

    const placedStaffIds = new Set();

    function buildDistrictCards(subordinates, pmKey, pmManagerName) {
      const distMap = new Map();
      subordinates.forEach(po => {
        placedStaffIds.add(po.id);
        const rawDist = po.District || "";
        const distList = [...new Set(splitMulti(rawDist).map(tidyDistrict))];
        const distName = distList[0] || (po.Division ? `${po.Division} Support` : "Interim District");
        if (!distMap.has(distName)) distMap.set(distName, []);
        distMap.get(distName).push(po);
      });

      const districts = [];
      for (const [distName, poList] of distMap.entries()) {
        districts.push({
          cardId: `n-d-${slugify(distName)}-${slugify(pmKey)}`,
          roleId: `d-${slugify(distName)}`,
          name: distName,
          designation: "District Operations",
          reportingManager: pmManagerName || "Program Manager",
          pos: poList.map(po => ({
            roleId: po.id,
            cleanName: getEmpName(po),
            name: `${getEmpName(po)} · ${shortDesignation(po.Designation)}`,
            designation: po.Designation || "Project Officer",
            reportingManager: resolveManagerName(po, pmManagerName || "Program Manager")
          }))
        });
      }
      return districts;
    }

    function getDivId(emp) {
      const rawDiv = String(emp.Division || "").trim().toLowerCase();
      const rawLoc = String(emp.Location || "").trim().toLowerCase();
      const geoCheck = `${rawDiv} ${rawLoc}`;

      if (geoCheck.includes("pune")) return "pune";
      if (geoCheck.includes("nagpur")) return "nagpur";
      if (geoCheck.includes("amravati")) return "amravati";
      if (geoCheck.includes("sambhajinagar") || geoCheck.includes("aurangabad") || geoCheck.includes("csn")) return "csn";
      if (geoCheck.includes("nashik") || geoCheck.includes("konkan")) return "nashik-konkan";

      const mgrEmail = getEmpMgrRef(emp);
      if (mgrEmail === "manoj@openlinksfoundation.org" || mgrEmail === "rahul@openlinksfoundation.org") return "pune";
      if (mgrEmail === "vishal@openlinksfoundation.org" || mgrEmail === "nitesh.olf@gmail.com") return "nagpur";
      if (mgrEmail === "amol.k@openlinksfoundation.org" || mgrEmail === "raghunath@openlinksfoundation.org" || mgrEmail === "mohan@openlinksfoundation.org") return "amravati";
      if (mgrEmail === "amol.r@openlinksfoundation.org" || mgrEmail === "ajay@openlinksfoundation.org") return "csn";
      if (mgrEmail === "shrikant@openlinksfoundation.org" || mgrEmail === "pruthviraj@openlinksfoundation.org" || mgrEmail === "manik@openlinksfoundation.org") return "nashik-konkan";

      const dists = [...splitMulti(emp.District), ...splitMulti(emp.Location)].map(tidyDistrict).map(d => d.toLowerCase());
      if (dists.some(d => ["pune", "solapur", "satara", "sangli", "kolhapur"].includes(d))) return "pune";
      if (dists.some(d => ["nagpur", "bhandara", "gadchiroli", "gondia", "wardha", "chandrapur"].includes(d))) return "nagpur";
      if (dists.some(d => ["amravati", "yavatmal", "washim", "buldhana", "akola"].includes(d))) return "amravati";
      if (dists.some(d => ["jalna", "beed", "nanded", "hingoli", "dharashiv", "latur"].includes(d))) return "csn";
      if (dists.some(d => ["nashik", "ahilyanagar", "jalgaon", "nandurbar", "palghar", "thane", "raigad", "ratnagiri"].includes(d))) return "nashik-konkan";

      return "pune";
    }

    // --- 1. MAHARASHTRA (MH) ---
    const mhStaff = activeStaff.filter(s => {
      const st = String(s.State || "").trim().toLowerCase();
      return st.includes("maha") || (!st && getEmpMgrRef(s).includes("openlinks") && !st.includes("chhatt") && !st.includes("madhya") && !st.includes("bihar"));
    });

    const activeCoo = mhStaff.find(e => /coo|state\s*lead/i.test(getEmpDesig(e)) || /coo/i.test(getEmpDept(e))) ||
      poolIdx.active.find(e => matchesRoleHolder(e, "coo"));
    const hasInactiveCoo = poolIdx.inactive.some(e => matchesRoleHolder(e, "coo") || /coo|state\s*lead/i.test(getEmpDesig(e)) || /coo/i.test(getEmpDept(e)));
    const coo = activeCoo || ((hasInactiveCoo || hasLiveFirestoreEmployees)
      ? { Name: "Vacant (Interim)", Designation: "State Lead (Vacant / Interim)", id: "vacant-statelead", isVacant: true }
      : { Name: "Vishvajit G Pawar", Designation: "COO", id: "OLF-23-010" });
    if (coo.id && !coo.isVacant) placedStaffIds.add(coo.id);

    const mhDivConfigs = [
      { id: "pune", title: "Pune Division", leadEmail: "manoj@openlinksfoundation.org", defaultLeadName: "Manoj C Girase", roleId: "dm-pune", role: "Associate Division Manager" },
      { id: "nagpur", title: "Nagpur Division", leadEmail: "vishal@openlinksfoundation.org", defaultLeadName: "Vishal J Dahat", roleId: "dm-nagpur", role: "Sr. Program Manager & Division Manager" },
      { id: "amravati", title: "Amravati Division", leadEmail: "amol.k@openlinksfoundation.org", defaultLeadName: "Amol Kukade", roleId: "dm-amravati", role: "Division Manager" },
      { id: "csn", title: "Chhatrapati Sambhajinagar Division", leadEmail: null, defaultLeadName: "Vacant (Interim)", roleId: "dm-csn", role: "Division Manager (Vacant)" },
      { id: "nashik-konkan", title: "Nashik & Konkan Division", leadEmail: "shrikant@openlinksfoundation.org", defaultLeadName: "Shrikant S Sawant", roleId: "dm-nashik", role: "Division Manager" }
    ];

    const divColumnsMap = new Map();
    mhDivConfigs.forEach(cfg => divColumnsMap.set(cfg.id, []));

    const mhManagersMap = new Map();
    const mhUnassigned = [];

    mhStaff.forEach(e => {
      if (e.id === coo.id) return;
      const mgrRef = getEmpMgrRef(e);
      const mgrInfo = findMgrEntry(mgrRef);
      if (!mgrInfo) {
        mhUnassigned.push(e);
        return;
      }

      // If reporting to Manoj Girase from CSN division, align under CSN Associate PM Somnath Swami if active
      if (mgrRef === "manoj@openlinksfoundation.org" && String(e.Division || "").includes("Sambhajinagar") && getEmpEmail(e) !== "somnathswami.olf@gmail.com") {
        const swami = byEmail.get("somnathswami.olf@gmail.com");
        if (swami) {
          if (!mhManagersMap.has("somnathswami.olf@gmail.com")) mhManagersMap.set("somnathswami.olf@gmail.com", { mgr: swami, isVacant: false, subs: [] });
          mhManagersMap.get("somnathswami.olf@gmail.com").subs.push(e);
          return;
        }
      }

      const mgrKey = mgrInfo.isVacant
        ? `vacant:${getEmpEmail(mgrInfo.emp) || slugify(getEmpName(mgrInfo.emp)) || mgrInfo.emp.id}`
        : (getEmpEmail(mgrInfo.emp) || mgrInfo.emp.id);

      if (!mhManagersMap.has(mgrKey)) {
        mhManagersMap.set(mgrKey, { mgr: mgrInfo.emp, isVacant: mgrInfo.isVacant, subs: [] });
      }
      mhManagersMap.get(mgrKey).subs.push(e);
    });

    const swami = byEmail.get("somnathswami.olf@gmail.com");
    if (swami && !mhManagersMap.has("somnathswami.olf@gmail.com")) {
      mhManagersMap.set("somnathswami.olf@gmail.com", { mgr: swami, isVacant: false, subs: [] });
    }

    for (const [mgrKey, entry] of mhManagersMap.entries()) {
      const mgr = entry.mgr;
      if (!entry.isVacant && mgr.id) placedStaffIds.add(mgr.id);

      const directStaff = entry.subs.filter(s => {
        const sEm = getEmpEmail(s);
        return !mhManagersMap.has(sEm) && !mhManagersMap.has(s.id);
      });
      if (directStaff.length === 0 && entry.subs.length > 0) continue;
      if (entry.isVacant && directStaff.length === 0) continue;

      const divId = entry.isVacant && directStaff.length ? getDivId(directStaff[0]) : getDivId(mgr);
      let label = mgr.Designation ? mgr.Designation.replace(/\s+Track$/i, "") : "Program Manager";
      if (/div/i.test(getEmpDept(mgr)) || /division\s*manager/i.test(label)) {
        label = "Division Manager";
      }

      const mgrLeadName = entry.isVacant ? "Vacant (Interim)" : getEmpName(mgr);
      const mgrDesignation = entry.isVacant ? `${label} (Vacant / Interim)` : (mgr.Designation || "Program Manager");
      const mgrReportingManager = resolveManagerName(mgr, "Manoj C Girase");
      const pmKeyId = entry.isVacant ? `vacant-${slugify(mgr.id || mgrKey)}` : (mgr.id || `pm-${slugify(mgrLeadName)}`);
      const districts = buildDistrictCards(directStaff, pmKeyId, mgrLeadName);
      const pmCol = {
        pmId: pmKeyId,
        roleId: pmKeyId,
        label: entry.isVacant ? `${label} (Vacant)` : label,
        name: mgrLeadName,
        designation: mgrDesignation,
        reportingManager: mgrReportingManager,
        isVacant: entry.isVacant,
        badge: `${directStaff.length} POs`,
        districts: districts
      };

      if (divColumnsMap.has(divId)) {
        divColumnsMap.get(divId).push(pmCol);
      } else {
        divColumnsMap.get("pune").push(pmCol);
      }
    }

    // Graceful fallback for unassigned/operational support in MH
    if (mhUnassigned.length > 0) {
      const unassignedByDiv = new Map();
      mhUnassigned.forEach(u => {
        const divId = getDivId(u);
        if (!unassignedByDiv.has(divId)) unassignedByDiv.set(divId, []);
        unassignedByDiv.get(divId).push(u);
      });

      for (const [divId, group] of unassignedByDiv.entries()) {
        const lead = group.find(s => /manager|lead|pm/i.test(s.Designation)) || group[0];
        placedStaffIds.add(lead.id);
        const remaining = group.filter(s => s.id !== lead.id);
        const leadReporting = resolveManagerName(lead, "Division Manager");
        const districts = buildDistrictCards(remaining.length ? remaining : [lead], lead.id, getEmpName(lead));
        const pmCol = {
          pmId: lead.id,
          roleId: lead.id,
          label: lead.Designation || "Program Operations",
          name: getEmpName(lead),
          designation: lead.Designation || "Program Operations",
          reportingManager: leadReporting,
          badge: "Support",
          districts: districts
        };
        if (divColumnsMap.has(divId)) {
          divColumnsMap.get(divId).push(pmCol);
        } else {
          divColumnsMap.get("pune").push(pmCol);
        }
      }
    }

    const mhDivisions = mhDivConfigs.map(cfg => {
      let leadEmp = cfg.leadEmail ? byEmail.get(cfg.leadEmail) : null;
      if (leadEmp && (!isActualDivisionManager(leadEmp) && cfg.id === "csn")) {
        leadEmp = null;
      }
      if (!leadEmp) {
        leadEmp = (activeStaff || []).find(s => {
          const divCheck = String(s.Division || "").toLowerCase();
          return isActualDivisionManager(s) && (
            (cfg.id === "csn" && (divCheck.includes("sambhajinagar") || divCheck.includes("aurangabad") || divCheck.includes("csn"))) ||
            (cfg.id === "amravati" && divCheck.includes("amravati")) ||
            (cfg.id === "pune" && divCheck.includes("pune")) ||
            (cfg.id === "nagpur" && divCheck.includes("nagpur")) ||
            (cfg.id === "nashik-konkan" && (divCheck.includes("nashik") || divCheck.includes("konkan")))
          );
        }) || null;
      }
      if (leadEmp) placedStaffIds.add(leadEmp.id);
      const isVacant = !leadEmp || getEmpName(leadEmp).toLowerCase() === "vacant";
      const cols = divColumnsMap.get(cfg.id) || [];
      if (hasLiveFirestoreEmployees && isVacant && cols.length === 0) return null;
      return {
        divisionId: cfg.id,
        state: "MH",
        divisionTitle: cfg.title,
        divisionLead: isVacant ? "Vacant (Interim)" : getEmpName(leadEmp),
        divisionRoleId: isVacant ? cfg.roleId : (leadEmp.id || cfg.roleId),
        divisionRole: isVacant ? "Division Manager (Vacant / Interim)" : (leadEmp.Designation || "Division Manager"),
        reportingManager: leadEmp ? resolveManagerName(leadEmp, "Vishvajit G Pawar") : resolveManagerName(coo, "Vishvajit G Pawar"),
        pmColumns: cols
      };
    }).filter(Boolean);

    const mhDistCount = mhDivisions.reduce((acc, div) => acc + div.pmColumns.reduce((pa, pm) => pa + pm.districts.length, 0), 0);
    const mhPoCount = mhDivisions.reduce((acc, div) => acc + div.pmColumns.reduce((pa, pm) => pa + pm.districts.reduce((da, d) => da + d.pos.length, 0), 0), 0);

    const stateLead = {
      roleId: coo.isVacant ? "vacant-statelead" : "statelead",
      name: getEmpName(coo) || "Vacant (Interim)",
      designation: coo.Designation || "State Lead",
      reportingManager: coo.isVacant ? "Leadership" : resolveManagerName(coo, "Prashant Patil"),
      title: "State Lead — Maharashtra",
      divisionsCount: mhDivisions.length,
      pmsCount: mhDivisions.reduce((acc, div) => acc + div.pmColumns.length, 0),
      districtsCount: mhDistCount,
      posCount: mhPoCount,
      activeStaffCount: mhStaff.length
    };

    function rankLead(desig) {
      const d = (desig || "").toLowerCase();
      if (d.includes("division manager") && !d.includes("associate")) return 100;
      if (d.includes("associate division manager")) return 90;
      if (d.includes("sr. program manager") || d.includes("senior program manager")) return 80;
      if (d.includes("program manager") && !d.includes("associate")) return 70;
      if (d.includes("associate program manager")) return 60;
      if (d.includes("sr. project officer") || d.includes("senior project officer")) return 40;
      if (d.includes("project officer") || d.includes("po")) return 30;
      return 10;
    }

    function buildStateDivisions(stateCode, stateStaff, stateLeadInfo, preferredDivNames) {
      const divGroups = new Map();
      const interimStaff = [];

      if (preferredDivNames && preferredDivNames.length) {
        preferredDivNames.forEach(name => {
          divGroups.set(name.toLowerCase(), { titleName: name, staff: [] });
        });
      }

      stateStaff.forEach(s => {
        const rawDiv = String(s.Division || "").trim();
        if (!rawDiv) {
          interimStaff.push(s);
          return;
        }

        let matchedKey = null;
        for (const [key] of divGroups.entries()) {
          if (rawDiv.toLowerCase().includes(key) || key.includes(rawDiv.toLowerCase())) {
            matchedKey = key;
            break;
          }
        }

        if (matchedKey) {
          divGroups.get(matchedKey).staff.push(s);
        } else {
          const cleanName = rawDiv.replace(/\s*Division$/i, "").trim();
          divGroups.set(cleanName.toLowerCase(), { titleName: cleanName, staff: [s] });
        }
      });

      if (interimStaff.length > 0) {
        divGroups.set("interim", { titleName: "Interim", staff: interimStaff });
      }

      const divisions = [];

      for (const [divKey, group] of divGroups.entries()) {
        const divStaff = group.staff;
        const baseName = group.titleName;
        const divTitle = `${baseName} Division`;
        const divId = `${stateCode.toLowerCase()}-${slugify(baseName)}`;

        const sortedByRank = [...divStaff].sort((a, b) => rankLead(b.Designation) - rankLead(a.Designation));
        let leadEmp = sortedByRank[0] || null;

        let leadName = "Vacant (Interim)";
        let leadRole = "Division Manager (Vacant / Interim)";
        let roleId = `dm-${divId}`;

        const stateLeadIsVacant = !stateLeadInfo || stateLeadInfo.isVacant;
        const stateLeadName = stateLeadInfo ? (getEmpName(stateLeadInfo) || "Vacant (Interim)") : "Vacant (Interim)";

        if (leadEmp) {
          const isFormalDM = /division\s*manager/i.test(leadEmp.Designation) && !/associate/i.test(leadEmp.Designation);
          if (isFormalDM) {
            leadName = getEmpName(leadEmp);
            leadRole = leadEmp.Designation || "Division Manager";
            roleId = leadEmp.id || `dm-${divId}`;
          } else if (!stateLeadIsVacant && stateLeadInfo && /division\s*manager/i.test(stateLeadInfo.Designation || stateLeadInfo.designation || "")) {
            leadName = stateLeadName;
            leadRole = stateLeadInfo.Designation || stateLeadInfo.designation || "Division Manager";
            roleId = stateLeadInfo.id || stateLeadInfo.roleId || `dm-${divId}`;
          } else {
            leadName = getEmpName(leadEmp);
            leadRole = `${leadEmp.Designation} / Interim Lead`;
            roleId = leadEmp.id || `dm-${divId}`;
          }
          placedStaffIds.add(leadEmp.id);
        } else if (!stateLeadIsVacant && stateLeadInfo && /division\s*manager/i.test(stateLeadInfo.Designation || stateLeadInfo.designation || "")) {
          leadName = stateLeadName;
          leadRole = stateLeadInfo.Designation || stateLeadInfo.designation || "Division Manager";
          roleId = stateLeadInfo.id || stateLeadInfo.roleId || `dm-${divId}`;
        }

        const mgrMap = new Map();
        const unassigned = [];

        divStaff.forEach(emp => {
          if (stateLeadInfo && !stateLeadIsVacant && emp.id === stateLeadInfo.id && divStaff.length > 1) {
            return;
          }

          const mgrRef = getEmpMgrRef(emp);
          const mgrInfo = findMgrEntry(mgrRef);
          if (mgrInfo) {
            const mgrKey = mgrInfo.isVacant
              ? `vacant:${getEmpEmail(mgrInfo.emp) || slugify(getEmpName(mgrInfo.emp)) || mgrInfo.emp.id}`
              : (getEmpEmail(mgrInfo.emp) || mgrInfo.emp.id);
            if (!mgrMap.has(mgrKey)) mgrMap.set(mgrKey, { mgr: mgrInfo.emp, isVacant: mgrInfo.isVacant, subs: [] });
            mgrMap.get(mgrKey).subs.push(emp);
          } else {
            unassigned.push(emp);
          }
        });

        const pmColumns = [];
        const placedInThisDiv = new Set();

        for (const [mgrKey, entry] of mgrMap.entries()) {
          const mgr = entry.mgr;
          const directStaff = entry.subs.filter(s => !mgrMap.has(getEmpEmail(s)) && !mgrMap.has(s.id));
          if (directStaff.length === 0) continue;

          directStaff.forEach(s => placedInThisDiv.add(s.id));

          let label = mgr.Designation ? mgr.Designation.replace(/\s+Track$/i, "") : "Program Manager";
          if (/division\s*manager/i.test(label)) {
            label = "Division Manager";
          }

          const mgrDisplayName = entry.isVacant ? "Vacant (Interim)" : getEmpName(mgr);
          const pmRoleId = entry.isVacant ? `vacant-${slugify(mgr.id || mgrKey)}-${divId}` : (mgr.id || `pm-${slugify(mgrDisplayName)}`);

          const districts = buildDistrictCards(directStaff, `${pmRoleId}-${divId}`, mgrDisplayName);
          pmColumns.push({
            pmId: `${pmRoleId}-${divId}`,
            roleId: pmRoleId,
            label: entry.isVacant ? `${label} (Vacant)` : label,
            name: mgrDisplayName,
            designation: entry.isVacant ? `${label} (Vacant / Interim)` : (mgr.Designation || "Program Manager"),
            reportingManager: resolveManagerName(mgr, leadName || "Division Manager"),
            isVacant: entry.isVacant,
            badge: `${districts.length} Districts · ${directStaff.length} POs`,
            districts: districts
          });
        }

        const remainingStaff = divStaff.filter(s => !placedInThisDiv.has(s.id) && (!stateLeadInfo || stateLeadIsVacant || s.id !== stateLeadInfo.id));
        if (remainingStaff.length > 0) {
          const unplacedMgrs = remainingStaff.filter(s => rankLead(s.Designation) >= 60);
          const unplacedOthers = remainingStaff.filter(s => rankLead(s.Designation) < 60);

          if (unplacedOthers.length > 0) {
            const leadForTrack = unplacedMgrs[0] || leadEmp || (!stateLeadIsVacant ? stateLeadInfo : null);
            const leadTrackName = leadForTrack ? getEmpName(leadForTrack) : "Vacant (Interim)";
            const districts = buildDistrictCards(unplacedOthers, `${divId}-support`, leadTrackName);
            const pmRoleId = leadForTrack ? (leadForTrack.id || `pm-${slugify(leadTrackName)}`) : `pm-${divId}-support`;
            pmColumns.push({
              pmId: `pm-${divId}-support`,
              roleId: pmRoleId,
              label: leadForTrack ? `${leadForTrack.Designation || 'Support'} / Interim Support` : "Vacant (Interim)",
              name: leadTrackName,
              designation: leadForTrack ? (leadForTrack.Designation || "Program Operations") : "Program Operations (Vacant / Interim)",
              reportingManager: leadForTrack ? resolveManagerName(leadForTrack, leadName || "Division Manager") : (leadName || "Division Manager"),
              isVacant: !leadForTrack,
              badge: `Interim Support · ${unplacedOthers.length} Staff`,
              districts: districts
            });
          }

          if (pmColumns.length === 0 && unplacedMgrs.length > 0) {
            unplacedMgrs.forEach(pm => {
              const districts = buildDistrictCards([pm], pm.id, getEmpName(pm));
              const pmRoleId = pm.id || `pm-${slugify(getEmpName(pm))}`;
              pmColumns.push({
                pmId: pm.id,
                roleId: pmRoleId,
                label: pm.Designation ? pm.Designation.replace(/\s+Track$/i, "") : "Program Manager",
                name: getEmpName(pm),
                designation: pm.Designation || "Program Manager",
                reportingManager: resolveManagerName(pm, leadName || "Division Manager"),
                badge: `${districts.length} Districts · 1 Staff`,
                districts: districts
              });
            });
          }
        }

        if (pmColumns.length === 0 && divStaff.length > 0) {
          const districts = buildDistrictCards(divStaff, `${divId}-all`, leadName);
          const pmRoleId = leadEmp ? leadEmp.id : `pm-${divId}`;
          pmColumns.push({
            pmId: leadEmp ? leadEmp.id : `pm-${divId}`,
            roleId: pmRoleId,
            label: leadRole,
            name: leadName,
            designation: leadRole,
            reportingManager: leadEmp ? resolveManagerName(leadEmp, leadName) : stateLeadName,
            badge: `${districts.length} Districts · ${divStaff.length} Staff`,
            districts: districts
          });
        }

        if (hasLiveFirestoreEmployees && !leadEmp && divStaff.length === 0 && pmColumns.length === 0) {
          continue;
        }

        divisions.push({
          divisionId: divId,
          state: stateCode,
          divisionTitle: divTitle,
          divisionLead: leadName,
          divisionRoleId: roleId,
          divisionRole: leadRole,
          reportingManager: leadEmp ? resolveManagerName(leadEmp, stateLeadName) : stateLeadName,
          pmColumns: pmColumns
        });
      }

      return divisions;
    }

    // --- 2. CHHATTISGARH (CH) ---
    const chStaff = activeStaff.filter(s => String(s.State || "").trim().toLowerCase().includes("chhatt"));
    const activeChLead = chStaff.find(e => /div/i.test(getEmpDept(e)) || /division\s*manager/i.test(getEmpDesig(e)));
    const inactiveChLead = !activeChLead && poolIdx.inactive.find(e => String(e.State || "").trim().toLowerCase().includes("chhatt") && (/div/i.test(getEmpDept(e)) || /division\s*manager/i.test(getEmpDesig(e))));
    const chLead = activeChLead || ((inactiveChLead || hasLiveFirestoreEmployees)
      ? { Name: "Vacant (Interim)", Designation: "Division Manager (Vacant / Interim)", id: "vacant-dm-cg", isVacant: true }
      : { Name: "Jeetendra Singh", Designation: "Division Manager", id: "OLF-24-046" });
    if (chLead.id && !chLead.isVacant) placedStaffIds.add(chLead.id);

    const chDivisions = buildStateDivisions("CH", chStaff, chLead, ["Raipur", "Durg", "Bastar", "Bilaspur", "Surguja"]);
    const chDistCount = chDivisions.reduce((acc, div) => acc + div.pmColumns.reduce((pa, pm) => pa + pm.districts.length, 0), 0);
    const chPoCount = chDivisions.reduce((acc, div) => acc + div.pmColumns.reduce((pa, pm) => pa + pm.districts.reduce((da, d) => da + d.pos.length, 0), 0), 0);
    const chPmsCount = chDivisions.reduce((acc, div) => acc + div.pmColumns.length, 0);

    const chRoot = {
      roleId: chLead.id || "dm-cg",
      name: getEmpName(chLead) || "Vacant (Interim)",
      designation: chLead.Designation || "Division Manager",
      reportingManager: chLead.isVacant ? resolveManagerName(coo, "Vishvajit G Pawar") : resolveManagerName(chLead, "Vishvajit G Pawar"),
      title: "State Lead — Chhattisgarh",
      divisionsCount: chDivisions.length,
      pmsCount: chPmsCount,
      districtsCount: chDistCount,
      posCount: chPoCount,
      activeStaffCount: chStaff.length
    };

    // --- 3. MADHYA PRADESH (MP) ---
    const mpStaff = activeStaff.filter(s => String(s.State || "").trim().toLowerCase().includes("madhya"));
    const activeMpLead = mpStaff.find(e => /pm/i.test(getEmpDept(e)) || /program\s*manager/i.test(getEmpDesig(e)));
    const inactiveMpLead = !activeMpLead && poolIdx.inactive.find(e => String(e.State || "").trim().toLowerCase().includes("madhya") && (/pm/i.test(getEmpDept(e)) || /program\s*manager/i.test(getEmpDesig(e))));
    const mpLead = activeMpLead || ((inactiveMpLead || hasLiveFirestoreEmployees)
      ? { Name: "Vacant (Interim)", Designation: "Program Manager (Vacant / Interim)", id: "vacant-pm-mp", isVacant: true }
      : { Name: "Abhijeet L Vaidhay", Designation: "Program Manager", id: "OLF-26-262" });
    if (mpLead.id && !mpLead.isVacant) placedStaffIds.add(mpLead.id);

    const mpDivisions = buildStateDivisions("MP", mpStaff, mpLead, ["Jabalpur"]);
    if (mpDivisions.length && !mpLead.isVacant && mpDivisions[0].divisionLead === getEmpName(mpLead)) {
      mpDivisions[0].divisionRole = "Program Manager / Interim";
    }
    const mpDistCount = mpDivisions.reduce((acc, div) => acc + div.pmColumns.reduce((pa, pm) => pa + pm.districts.length, 0), 0);
    const mpPoCount = mpDivisions.reduce((acc, div) => acc + div.pmColumns.reduce((pa, pm) => pa + pm.districts.reduce((da, d) => da + d.pos.length, 0), 0), 0);
    const mpPmsCount = mpDivisions.reduce((acc, div) => acc + div.pmColumns.length, 0);

    const mpRoot = {
      roleId: mpLead.id || "pm-v2",
      name: getEmpName(mpLead) || "Vacant (Interim)",
      designation: mpLead.isVacant ? "Program Manager (Vacant / Interim)" : "Program Manager / Interim",
      reportingManager: mpLead.isVacant ? resolveManagerName(coo, "Vishvajit G Pawar") : resolveManagerName(mpLead, "Vishvajit G Pawar"),
      title: "State Operations — Madhya Pradesh",
      divisionsCount: mpDivisions.length,
      pmsCount: mpPmsCount,
      districtsCount: mpDistCount,
      posCount: mpPoCount,
      activeStaffCount: mpStaff.length
    };

    // --- 4. BIHAR (BR) ---
    const brStaff = activeStaff.filter(s => String(s.State || "").trim().toLowerCase().includes("bihar"));
    const activeBrLead = byEmail.get("manoj@openlinksfoundation.org") || brStaff.find(e => /div|pm/i.test(getEmpDept(e)) || /manager/i.test(getEmpDesig(e)));
    const inactiveBrLead = !activeBrLead && poolIdx.inactiveByEmail.get("manoj@openlinksfoundation.org");
    const brLead = activeBrLead || ((inactiveBrLead || hasLiveFirestoreEmployees)
      ? { Name: "Vacant (Interim)", Designation: "Associate Division Manager (Vacant / Interim)", id: "vacant-dm-br", isVacant: true }
      : { Name: "Manoj C Girase", Designation: "Associate Division Manager", id: "OLF-23-017" });

    const brDivisions = buildStateDivisions("BR", brStaff, brLead, ["Munger"]);
    if (brDivisions.length) {
      brDivisions[0].divisionLead = getEmpName(brLead) || "Vacant (Interim)";
      brDivisions[0].divisionRole = brLead.isVacant ? "Associate Division Manager (Vacant / Interim)" : "Associate Division Manager / Interim";
      brDivisions[0].divisionRoleId = brLead.id || "dm-pune";
    }
    const brDistCount = brDivisions.reduce((acc, div) => acc + div.pmColumns.reduce((pa, pm) => pa + pm.districts.length, 0), 0);
    const brPoCount = brDivisions.reduce((acc, div) => acc + div.pmColumns.reduce((pa, pm) => pa + pm.districts.reduce((da, d) => da + d.pos.length, 0), 0), 0);
    const brPmsCount = brDivisions.reduce((acc, div) => acc + div.pmColumns.length, 0);

    const brRoot = {
      roleId: brLead.id || "dm-pune",
      name: getEmpName(brLead) || "Vacant (Interim)",
      designation: brLead.isVacant ? "Associate Division Manager (Vacant / Interim)" : "Associate Division Manager / Interim",
      reportingManager: brLead.isVacant ? resolveManagerName(coo, "Vishvajit G Pawar") : resolveManagerName(brLead, "Vishvajit G Pawar"),
      title: "State Operations — Bihar",
      divisionsCount: brDivisions.length,
      pmsCount: brPmsCount,
      districtsCount: brDistCount,
      posCount: brPoCount,
      activeStaffCount: brStaff.length
    };

    return {
      stateLead,
      mhDivisions,
      chRoot,
      chDivisions,
      mpRoot,
      mpDivisions,
      brRoot,
      brDivisions
    };
  }

  // Pre-seed dynamic tree immediately from baseline staff
  dynamicTree = buildOperationalTree(liveEmployees);
  window.TEAM_PERFORMANCE_TREE = dynamicTree;

  // --- Live Data Loader ---

  function fetchLiveEmployees() {
    return (async function () {
      // 1. Try StaffConnect in-app reader
      if (typeof window.olfGetEmployees === "function") {
        try {
          const emps = await window.olfGetEmployees();
          if (Array.isArray(emps) && emps.length > 0) {
            hasLiveFirestoreEmployees = true;
            console.log("[TeamPerformance] Loaded " + emps.length + " employees via window.olfGetEmployees");
            return emps;
          }
        } catch (err) {
          console.warn("[TeamPerformance] olfGetEmployees error, falling back to REST API:", err);
        }
      }

      // 2. Try Firestore REST API directly (100% read-only)
      try {
        const resp = await fetch("https://firestore.googleapis.com/v1/projects/olf-staff-connect-b1d54/databases/(default)/documents/Employees?pageSize=300");
        if (resp.ok) {
          const json = await resp.json();
          const docs = json.documents || [];
          const parsed = docs.map(d => {
            const id = d.name.split("/").pop();
            const fields = {};
            for (const [k, v] of Object.entries(d.fields || {})) {
              fields[k] = v.stringValue ?? v.integerValue ?? v.booleanValue ?? (v.nullValue !== undefined ? null : JSON.stringify(v));
            }
            return { id, ...fields };
          });
          if (parsed.length > 0) {
            hasLiveFirestoreEmployees = true;
            console.log("[TeamPerformance] Loaded " + parsed.length + " employees via Firestore REST API");
            return parsed;
          }
        }
      } catch (err) {
        console.warn("[TeamPerformance] Firestore REST API fetch failed, falling back to snapshot:", err);
      }

      // 3. Fallback to cached snapshot
      return CACHED_PROGRAM_STAFF;
    })();
  }

  const SCORECARD_FIELDS = ["goals", "role", "resp", "priority", "annexures", "updatedBy", "updatedAt"];

  function persistCustomDataLocally() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(customData));
    } catch (e) {
      console.warn("[TeamPerformance] localStorage save failed:", e);
    }
  }

  async function syncFirestoreScorecards() {
    if (!window.SmartGoalsScorecards || typeof window.SmartGoalsScorecards.listAll !== "function") {
      return false;
    }
    try {
      const cloudMap = await window.SmartGoalsScorecards.listAll();
      if (cloudMap && typeof cloudMap === "object") {
        for (const [roleId, entry] of Object.entries(cloudMap)) {
          if (!roleId || !entry || typeof entry !== "object") continue;
          const merged = Object.assign({}, customData[roleId] || {});
          for (const key of SCORECARD_FIELDS) {
            if (entry[key] !== undefined) merged[key] = entry[key];
          }
          customData[roleId] = merged;
        }
        persistCustomDataLocally();
      }
      return true;
    } catch (e) {
      console.warn("[TeamPerformance] Could not sync Firestore scorecards:", e);
      return false;
    }
  }

  async function initLiveData() {
    try {
      const emps = await fetchLiveEmployees();
      if (Array.isArray(emps) && emps.length) {
        liveEmployees = emps;
        if (emps !== CACHED_PROGRAM_STAFF) {
          hasLiveFirestoreEmployees = true;
        }
      }
    } catch (e) {
      console.warn("[TeamPerformance] Error in initLiveData:", e);
    }
    dynamicTree = buildOperationalTree(liveEmployees);
    window.TEAM_PERFORMANCE_TREE = dynamicTree;
    await Promise.all([syncFirestoreScorecards(), syncFirestoreHierarchyConfig()]);
  }

  // Only the 20 official roles from OLF_OrgChart_03Aug_update.html retain pre-populated scorecards.
  // All other roles/employees open completely blank unless saved in customData.
  function resolveRoleFromStaff(roleId) {
    if (!roleId) return null;
    const cleanId = String(roleId).trim();
    if (OFFICIAL_ORGCHART_ROLE_IDS.has(cleanId)) {
      return officialOrgRoles[cleanId] || originalTemplateSnapshot[cleanId] || null;
    }
    return null;
  }

  // ------------------------------------------------------------------
  // Program Implementation scorecard templates (start)
  // TEAM_PERFORMANCE_ROLES is used for Program Implementation cards only
  // (state leads plus DM / PM / PO / district across MH, CH, MP and BR).
  // Non-Program HQ roles stay blank; customData still overrides each field.
  // ------------------------------------------------------------------
  const PROGRAM_TIER_FALLBACK = { dm: "dm-pune", pm: "pm-p1", po: "po-pune-bhairav", d: "d-pune" };
  const NON_PROGRAM_ROLE_IDS = new Set([
    "it-ops-associate", "curation-associate", "content-associate", "partnerships-team"
  ]);
  const PROGRAM_DIVISION_PREFIXES = ["cg", "pune", "nagpur", "amravati", "csn", "nashik"];

  function _programRoles() {
    return (typeof window !== "undefined" && window.TEAM_PERFORMANCE_ROLES) || {};
  }

  function _roleHasContent(role) {
    if (!role || typeof role !== "object") return false;
    const has = (v) => Array.isArray(v) && v.length > 0;
    return Boolean(has(role.goals) || has(role.resp) || has(role.priority) || has(role.annexures) || role.role);
  }

  function _programBaseId(id) {
    return String(id || "").trim().replace(/^(pune|nagpur|amravati|csn|nashik|cg)-/i, "");
  }

  function _programDivisions(tree) {
    const t = tree || {};
    return [
      ...(t.mhDivisions || []), ...(t.chDivisions || []),
      ...(t.mpDivisions || []), ...(t.brDivisions || [])
    ];
  }

  function _programTreeIds() {
    const tree = dynamicTree || window.TEAM_PERFORMANCE_TREE || {};
    const ids = new Set();
    const add = (v) => { if (v) ids.add(String(v)); };
    if (tree.stateLead) add(tree.stateLead.roleId);
    [tree.chRoot, tree.mpRoot, tree.brRoot].forEach(root => add(root && root.roleId));
    _programDivisions(tree).forEach(div => {
      add(div.divisionRoleId);
      (div.pmColumns || []).forEach(pm => {
        add(pm.pmId);
        (pm.districts || []).forEach(d => {
          add(d.roleId);
          (d.pos || []).forEach(po => add(po.roleId));
        });
      });
    });
    return ids;
  }

  function _knownDistrictTokens() {
    const tokens = new Set();
    Object.keys(_programRoles()).forEach(key => {
      const base = _programBaseId(key).toLowerCase();
      if (base.startsWith("d-")) tokens.add(base.slice(2).split("-")[0]);
    });
    return tokens;
  }

  function _tierKeys(tier) {
    const roles = _programRoles();
    const byBase = new Map();
    Object.keys(roles).forEach(key => {
      if (!_roleHasContent(roles[key])) return;
      const base = _programBaseId(key).toLowerCase();
      if (!base.startsWith(`${tier}-`)) return;
      const existing = byBase.get(base);
      if (!existing || key.toLowerCase() === base) byBase.set(base, key);
    });
    return [...byBase.values()];
  }

  // Every name a role is known by (live staff, tree placement and template data).
  function _programPersonNames(id) {
    const names = [];
    const add = (v) => { const s = String(v || "").trim(); if (s && !names.includes(s)) names.push(s); };
    const emp = (liveEmployees || []).find(e => String(e.id || "").trim() === id);
    if (emp) add(getEmpName(emp));
    const tree = dynamicTree || window.TEAM_PERFORMANCE_TREE || {};
    if (tree.stateLead && String(tree.stateLead.roleId || "") === id) add(tree.stateLead.name);
    for (const root of [tree.chRoot, tree.mpRoot, tree.brRoot]) {
      if (root && String(root.roleId || "") === id) add(root.name);
    }
    for (const div of _programDivisions(tree)) {
      if (String(div.divisionRoleId || "") === id) add(div.divisionLead);
      for (const pm of div.pmColumns || []) {
        if (String(pm.pmId || "") === id) add(pm.name);
        for (const d of pm.districts || []) {
          if (String(d.roleId || "") === id) add(d.name);
          for (const po of d.pos || []) {
            if (String(po.roleId || "") === id) add(po.cleanName || String(po.name || "").split("·")[0].trim());
          }
        }
      }
    }
    const role = _programRoles()[id] || _programRoles()[_programBaseId(id)];
    if (role && role.person) add(String(role.person).split("·")[0].trim());
    return names;
  }

  function _programPersonName(id) {
    const names = _programPersonNames(id);
    return names[0] || "";
  }

  function _normalizeName(value) {
    return String(value || "").toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
  }

  function _levenshtein(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }

  // Strict: full name match, or BOTH first and last names close-match.
  // A single-token entry (e.g. "Tawheeda") may only match the first name.
  function _nameMatches(a, b) {
    const na = _normalizeName(a);
    const nb = _normalizeName(b);
    if (!na || !nb) return false;
    if (na === nb) return true;
    const at = na.split(" ");
    const bt = nb.split(" ");
    const close = (x, y) => {
      if (!x || !y) return false;
      if (x === y) return true;
      const min = Math.min(x.length, y.length);
      if (min < 4) return false;
      return _levenshtein(x, y) <= (min >= 6 ? 2 : 1);
    };
    if (at.length >= 2 && bt.length >= 2) {
      return close(at[0], bt[0]) && close(at[at.length - 1], bt[bt.length - 1]);
    }
    const single = at.length === 1 ? at[0] : bt[0];
    const multi = at.length === 1 ? bt : at;
    return close(single, multi[0]);
  }

  function _contextTokens(id) {
    const known = _knownDistrictTokens();
    return new Set(_programBaseId(id).toLowerCase().split("-").filter(t => known.has(t)));
  }

  function _programTier(id) {
    const base = _programBaseId(id).toLowerCase();
    if (base === "statelead" || base.startsWith("sl-")) return "sl";
    if (base.startsWith("dm-") || base === "division") return "dm";
    if (base.startsWith("pm-")) return "pm";
    if (base.startsWith("po-")) return "po";
    if (base.startsWith("d-")) return "d";
    return "";
  }

  function _tierFromEmployee(id) {
    const emp = (liveEmployees || []).find(e => String(e.id || "").trim() === id);
    const desig = emp ? getEmpDesig(emp).toLowerCase() : "";
    const role = _programRoles()[id] || _programRoles()[_programBaseId(id)] || {};
    const text = `${desig} ${String(role.level || role.title || "").toLowerCase()}`;
    if (/state\s*lead|\bcoo\b/.test(text)) return "sl";
    if (/division\s*manager/.test(text)) return "dm";
    if (/program\s*manager/.test(text)) return "pm";
    if (/project\s*officer|\bpo\b|support/.test(text)) return "po";
    if (/\bdistrict\b/.test(text)) return "d";
    return "";
  }

  function _candidateIds(id, rawId) {
    const out = [];
    const push = (v) => {
      const s = String(v || "").trim();
      if (s && !out.includes(s)) out.push(s);
    };
    push(id);
    push(rawId);
    [id, rawId].forEach(v => push(_programBaseId(v)));
    const base = _programBaseId(id);
    PROGRAM_DIVISION_PREFIXES.forEach(p => push(`${p}-${base}`));
    return out;
  }

  function _isProgramScoped(lookupId, rawId) {
    const id = String(lookupId || "").trim();
    if (!id) return false;
    if (NON_PROGRAM_ROLE_IDS.has(id.toLowerCase())) return false;

    const ids = _programTreeIds();
    if (ids.has(id)) return true;

    const emp = (liveEmployees || []).find(e => String(e.id || "").trim() === id);
    if (emp) return isProgramImplementation(emp);

    const base = _programBaseId(id);
    if (ids.has(base)) return true;

    const roles = _programRoles();
    if (roles[id] || roles[base]) return true;
    if (PROGRAM_DIVISION_PREFIXES.some(p => roles[`${p}-${base}`])) return true;

    return false;
  }

  function resolveProgramScorecard(lookupId, rawId) {
    const id = String(lookupId || "").trim();
    if (!id || OFFICIAL_ORGCHART_ROLE_IDS.has(id)) return null;
    const roles = _programRoles();
    if (!roles || !Object.keys(roles).length) return null;
    if (!_isProgramScoped(id, rawId)) return null;

    const tier = _programTier(id) || _programTier(rawId) || _tierFromEmployee(id);
    const clone = (role) => JSON.parse(JSON.stringify(role));
    const templateOrNull = (role) => (_roleHasContent(role) ? clone(role) : null);

    // a) Exact or alias id (division-prefixed variants included).
    for (const candidate of _candidateIds(id, rawId)) {
      if (_roleHasContent(roles[candidate])) return clone(roles[candidate]);
    }

    // b) State Lead.
    if (tier === "sl") {
      return templateOrNull(roles["statelead"]) || templateOrNull(roles["sl-mh"]);
    }

    // c) District: own template, else the shared District template.
    if (tier === "d") {
      return templateOrNull(roles["d-pune"]);
    }

    if (!tier) return null;

    // d) DM / PM / PO by person name, avoiding first-name-only collisions.
    const person = _programPersonName(id);
    if (person) {
      const matches = _tierKeys(tier).filter(key =>
        _programPersonNames(key).some(name => _nameMatches(person, name))
      );
      let matchKey = matches.length === 1 ? matches[0] : "";
      if (!matchKey && matches.length > 1) {
        const ctx = _contextTokens(id);
        matchKey = matches.find(key => [..._contextTokens(key)].some(t => ctx.has(t))) || "";
      }
      if (matchKey) return clone(roles[matchKey]);
    }

    // e) Tier fallback for newer Program Implementation staff.
    const fallback = PROGRAM_TIER_FALLBACK[tier];
    return fallback ? templateOrNull(roles[fallback]) : null;
  }
  // Program Implementation scorecard templates (end)
  // ------------------------------------------------------------------

  function getRoleData(roleId) {
    const rawId = String(roleId || "").trim();
    let lookupId = rawId;
    if (!OFFICIAL_ORGCHART_ROLE_IDS.has(lookupId) && /-([a-z]{2}-[a-z0-9_-]+)$/i.test(lookupId)) {
      const stripped = lookupId.replace(/-([a-z]{2}-[a-z0-9_-]+)$/i, "");
      if (OFFICIAL_ORGCHART_ROLE_IDS.has(stripped) || (liveEmployees || []).some(e => e.id === stripped)) {
        lookupId = stripped;
      }
    }

    let original = OFFICIAL_ORGCHART_ROLE_IDS.has(lookupId)
      ? (officialOrgRoles[lookupId] || originalTemplateSnapshot[lookupId] || {})
      : {};
    if (!OFFICIAL_ORGCHART_ROLE_IDS.has(lookupId)) {
      // Program Implementation templates come from TEAM_PERFORMANCE_ROLES;
      // HQ roles stay blank here (customData still overrides below).
      const programTemplate = resolveProgramScorecard(lookupId, rawId);
      if (programTemplate) original = programTemplate;
    }
    const custom = customData[lookupId] || (rawId !== lookupId ? customData[rawId] : null) || {};

    let goals = custom.goals != null ? JSON.parse(JSON.stringify(custom.goals)) : JSON.parse(JSON.stringify(original.goals || []));
    if (custom.goals && custom.goals.length > 0 && original.goals && original.goals.length > 0) {
      const hasContent = custom.goals.some(g => (g.title || g.goal || "").trim() || (g.measure || g.measures || "").trim());
      if (!hasContent) {
        goals = JSON.parse(JSON.stringify(original.goals));
      }
    }

    const resp = custom.resp != null ? JSON.parse(JSON.stringify(custom.resp)) : JSON.parse(JSON.stringify(original.resp || []));
    const priority = custom.priority != null ? JSON.parse(JSON.stringify(custom.priority)) : JSON.parse(JSON.stringify(original.priority || []));
    const annexures = custom.annexures != null ? JSON.parse(JSON.stringify(custom.annexures)) : JSON.parse(JSON.stringify(original.annexures || []));
    const roleText = custom.role != null ? custom.role : (original.role || "");

    return {
      name: custom.name || original.name || "",
      level: custom.level || original.level || "Role Details",
      title: custom.title || original.title || "Designation",
      person: custom.person || original.person || "",
      reportingManager: custom.reportingManager || original.reportingManager || resolveManagerName(original, ""),
      hasData: Boolean(original.hasData || roleText || resp.length || goals.length || priority.length || annexures.length),
      role: roleText,
      resp: resp,
      goals: goals,
      priority: priority,
      annexures: annexures
    };
  }

  async function saveRolePatch(roleId, patch) {
    const cleanId = String(roleId || "").trim();
    if (!cleanId || !patch || typeof patch !== "object") return false;
    if (!customData[cleanId]) customData[cleanId] = {};
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) customData[cleanId][k] = v;
    }
    persistCustomDataLocally();

    if (window.SmartGoalsScorecards) {
      try {
        const entries = Object.entries(patch).filter(([, v]) => v !== undefined);
        if (entries.length > 1 && typeof window.SmartGoalsScorecards.saveRole === "function") {
          await window.SmartGoalsScorecards.saveRole(cleanId, Object.fromEntries(entries));
        } else if (typeof window.SmartGoalsScorecards.saveField === "function") {
          for (const [k, v] of entries) {
            await window.SmartGoalsScorecards.saveField(cleanId, k, v);
          }
        } else if (typeof window.SmartGoalsScorecards.saveRole === "function") {
          await window.SmartGoalsScorecards.saveRole(cleanId, Object.fromEntries(entries));
        }
        return true;
      } catch (e) {
        console.error("[TeamPerformance] Firestore scorecard save failed:", e);
        toast("Failed to save scorecard to cloud: " + ((e && e.message) || "Please try again."), "error");
        return false;
      }
    }
    return true;
  }

  async function saveRoleField(roleId, fieldName, value) {
    return saveRolePatch(roleId, { [fieldName]: value });
  }

  async function resetRoleToTemplate(roleId) {
    const cleanId = String(roleId || "").trim();
    if (!cleanId) return false;
    // Clear every alias getRoleData may read for this card (e.g. "po-x-ch-y" -> "po-x").
    const aliases = new Set([cleanId]);
    const suffixMatch = cleanId.match(/-([a-z]{2}-[a-z0-9_-]+)$/i);
    if (!OFFICIAL_ORGCHART_ROLE_IDS.has(cleanId) && suffixMatch) {
      const stripped = cleanId.slice(0, suffixMatch.index);
      if (OFFICIAL_ORGCHART_ROLE_IDS.has(stripped) || (liveEmployees || []).some(e => e.id === stripped)) {
        aliases.add(stripped);
      }
    }
    aliases.forEach(id => delete customData[id]);
    persistCustomDataLocally();
    if (OFFICIAL_ORGCHART_ROLE_IDS.has(cleanId) && originalTemplateSnapshot[cleanId]) {
      officialOrgRoles[cleanId] = JSON.parse(JSON.stringify(originalTemplateSnapshot[cleanId]));
    }
    if (window.SmartGoalsScorecards && typeof window.SmartGoalsScorecards.resetRole === "function") {
      try {
        await window.SmartGoalsScorecards.resetRole(cleanId);
        return true;
      } catch (e) {
        console.error("[TeamPerformance] Firestore scorecard reset failed:", e);
        toast("Failed to reset scorecard in cloud: " + ((e && e.message) || "Please try again."), "error");
        return false;
      }
    }
    return true;
  }

  // HTML escape helper
  function esc(str) {
    if (str == null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  // Escape a value for a JS string literal that lives inside an HTML onclick
  // attribute. The HTML parser decodes entities (e.g. &#039; -> ') before the
  // JS runs, so quotes must be JS-escaped first, then HTML-escaped.
  function escAttrJs(str) {
    if (str == null) return "";
    return esc(String(str)
      .replace(/\\/g, "\\\\")
      .replace(/'/g, "\\'")
      .replace(/[\r\n]+/g, " "));
  }

  function renderMultiline(text) {
    if (!text) return "";
    return esc(text).replace(/\n/g, "<br>");
  }

  function formatMeasureText(text) {
    if (!text) return "";
    const lines = String(text).split("\n");
    return lines.map(line => {
      let l = line.trim();
      if (!l) return "";
      let isSubBullet = false;
      let isMainBullet = false;
      if (l.startsWith(">>")) {
        isSubBullet = true;
        l = l.slice(2).trim();
      } else if (l.startsWith("~~")) {
        isMainBullet = true;
        l = l.slice(2).trim();
      }
      l = l.replace(/\uFFFD/g, "≥");
      const escaped = esc(l);
      if (isSubBullet) {
        return `<div style="padding-left: 14px; margin: 2px 0; color: #374151;">&bull; ${escaped}</div>`;
      }
      if (isMainBullet) {
        return `<div style="margin: 4px 0 2px 0; font-weight: 600; color: #1F2937;">${escaped}</div>`;
      }
      return `<div style="margin: 2px 0;">${escaped}</div>`;
    }).filter(Boolean).join("");
  }

  // --- Tree Rendering ---

  function renderDivisionPills() {
    const container = document.getElementById("tpDivisionPills");
    const bar = document.getElementById("tpDivisionBar");
    if (!container || !bar) return;

    bar.style.display = "flex";

    const tree = window.TEAM_PERFORMANCE_TREE || dynamicTree || {};

    let divisions = [];
    if (activeState === "MH") {
      divisions = tree.mhDivisions || [];
    } else if (activeState === "CH") {
      divisions = tree.chDivisions || [];
    } else if (activeState === "MP") {
      divisions = tree.mpDivisions || [];
    } else if (activeState === "BR") {
      divisions = tree.brDivisions || [];
    }

    let html = `<button type="button" class="tp-pill-btn ${expandedDivisions.size === 0 ? "active" : ""}" onclick="window.TeamPerformance.collapseAll()">Overview (All Collapsed)</button>`;
    divisions.forEach(d => {
      const isExpanded = expandedDivisions.has(d.divisionId);
      html += `<button type="button" class="tp-pill-btn ${isExpanded ? "active" : ""}" onclick="window.TeamPerformance.toggleDivision('${escAttrJs(d.divisionId)}')">${esc(d.divisionTitle.replace(/\s*Division$/i, ""))} <span class="tp-pill-badge">${isExpanded ? "Hide ▲" : "View Team ▼"}</span></button>`;
    });
    container.innerHTML = html;
  }


  function matchesRoleHolder(e, cleanRole) {
    const eName = getEmpName(e).toLowerCase();
    const eDesig = getEmpDesig(e).toLowerCase();
    const eEmail = getEmpEmail(e);

    if (cleanRole === "ceo" && (eDesig === "ceo" || eEmail.startsWith("sanjay") || (eName.startsWith("sanjay") && eName.includes("dalmia")))) return true;
    if (cleanRole === "cos" && (eEmail.startsWith("reena") || (eName.startsWith("reena") && eName.includes("dalmia")))) return true;
    if (cleanRole === "coo" && (eDesig === "coo" || eEmail.startsWith("vishvajit") || (eName.startsWith("vishvajit") && eName.includes("pawar")))) return true;
    if (cleanRole === "strategy" && (eEmail.startsWith("rajeev") || eName.includes("rajeev"))) return true;
    if (cleanRole === "platform" && (eEmail.startsWith("craig") || eName.includes("craig") || (eDesig.includes("head") && eDesig.includes("platform")))) return true;
    if (cleanRole === "head-partnership" && (eEmail.startsWith("sanjay") || (eName.startsWith("sanjay") && eName.includes("dalmia")))) return true;
    if (cleanRole === "lead-partnership" && (eEmail.startsWith("sheeba") || eName.includes("sheeba"))) return true;
    if (cleanRole === "partnership-mgr" && (eEmail.startsWith("sowmya") || eName.includes("sowmya"))) return true;
    if (cleanRole === "finance" && (eEmail.startsWith("accounts") || eEmail.startsWith("anjali.dandile") || (eName.includes("anjali") && eName.includes("dandile")))) return true;
    if (cleanRole === "office-admin" && (eEmail.startsWith("vishal.nagawade") || (eName.includes("vishal") && eName.includes("nagawade")) || (eDesig.includes("admin") && eDesig.includes("officer")))) return true;
    if (cleanRole === "talent-acquisition" && (eEmail.startsWith("talent") || eName.includes("raghav"))) return true;
    if (cleanRole === "prog-gov" && (eEmail.startsWith("hemant") || (eName.includes("hemant") && eName.includes("sahu")))) return true;
    if (cleanRole === "itops" && (eEmail.startsWith("omkar") || eEmail.startsWith("itadmin") || (eName.includes("omkar") && eName.includes("yelgandalkar")))) return true;
    if (cleanRole === "prog-insights" && (eEmail.startsWith("prashant@") || (eName.includes("prashant") && (eName.includes("bhondve") || eName.includes("bondve"))) || (eDesig.includes("lead") && eDesig.includes("insight")))) return true;
    if (cleanRole === "prod-enable" && (eEmail.startsWith("bharat") || eName.includes("bharat"))) return true;
    if (cleanRole === "community" && (eEmail.startsWith("tejal@") || eEmail.startsWith("lifeskills@") || (eName.includes("tejal") && eName.includes("hande")))) return true;
    if (cleanRole === "marketing-mgr" && (eEmail.startsWith("vaibhavi") || eName.includes("vaibhavi"))) return true;
    if (cleanRole === "events-mgr" && (eEmail.startsWith("anjali@") || eEmail.includes("anjalibisht") || (eName.includes("anjali") && eName.includes("bisht")))) return true;
    if (cleanRole === "team-dev" && (eEmail.startsWith("aditee") || eName.includes("aditee"))) return true;
    if (cleanRole === "curation-lead" && (eEmail.startsWith("vaidehi") || eName.includes("vaidehi"))) return true;
    if (cleanRole === "advisory-george" && (eEmail.startsWith("george") || eName.includes("george"))) return true;
    if (cleanRole === "advisory-shalini" && (eEmail.startsWith("shalini") || eName.includes("shalini"))) return true;

    return false;
  }

  function getLiveRoleHolder(roleId) {
    const pool = getPool();
    if (!pool.length) return null;
    const cleanRole = String(roleId || "").toLowerCase();
    return pool.find(e => isActiveEmployee(e) && matchesRoleHolder(e, cleanRole)) || null;
  }

  function getInactiveRoleHolder(roleId) {
    const pool = getPool();
    if (!pool.length) return null;
    const cleanRole = String(roleId || "").toLowerCase();
    return pool.find(e => !isActiveEmployee(e) && matchesRoleHolder(e, cleanRole)) || null;
  }

  function resolveLiveEmployeeName(roleId, fallbackName) {
    if (!liveEmployees || !liveEmployees.length) return fallbackName;
    const match = getLiveRoleHolder(roleId);
    return match ? (getEmpName(match) || fallbackName) : fallbackName;
  }

  function toMemberObj(emp, fallbackMgr) {
    const desig = getEmpDesig(emp) || "Associate";
    return {
      id: emp.id || (getEmpEmail(emp) ? getEmpEmail(emp).split("@")[0] : slugify(getEmpName(emp))),
      name: getEmpName(emp) || "Team Member",
      email: getEmpEmail(emp),
      title: desig,
      dept: getEmpDept(emp),
      reportingManager: resolveManagerName(emp, fallbackMgr || ""),
      mgrRef: getEmpMgrRef(emp),
      tag: /intern/i.test(desig) ? "Intern" : (/lead|sr|senior|manager/i.test(desig) ? "Senior" : "Associate"),
      raw: emp
    };
  }

  function getSubDeptConfigs() {
    const subDepts = (window.OLF_ORGCHART_DATA && window.OLF_ORGCHART_DATA.subDepts) || {};
    return {
      "itops": {
        leadRoleId: "itops",
        leadEmail: "omkar@openlinksfoundation.org",
        leadFallback: { id: "omkar", name: "Omkar Yelgandalkar", title: "IT Operations Manager", reportingManager: "Craig H Dsouza" },
        leadMatcher: e => matchesRoleHolder(e, "itops"),
        memberMatcher: e => {
          const dept = getEmpDept(e).toLowerCase(), desig = getEmpDesig(e).toLowerCase(), mgr = getEmpMgrRef(e);
          if (dept.includes("product") || dept.includes("insight") || dept.includes("content") || dept.includes("curat")) return false;
          if (matchesRoleHolder(e, "prod-enable") || matchesRoleHolder(e, "prog-insights") || matchesRoleHolder(e, "prog-gov")) return false;
          return dept.includes("it ops") || dept.includes("it-ops") || dept.includes("information technology") ||
                 desig.includes("it ops") || desig.includes("it operation") || mgr.startsWith("omkar@") ||
                 (desig.includes("technical lead") && (dept === "" || dept.includes("it") || dept.includes("tech")));
        },
        fallbackMembers: [
          { id: "hritik", email: "hritik@openlinksfoundation.org", name: "Hritik Takawale", title: "Technical Lead", tag: "Lead" },
          { id: "ishwari", email: "ishwari@openlinksfoundation.org", name: "Ishwari Potekar", title: "Technical Lead", tag: "Lead" },
          { id: "vaishnavi", email: "vaishnavi@openlinksfoundation.org", name: "Vaishnavi Patil", title: "IT Ops Associate", tag: "Associate" },
          { id: "vishal", email: "vishaltupkar@openlinksfoundation.org", name: "Vishal Tupkar", title: "IT Ops Associate", tag: "Associate" },
          { id: "sanket", email: "sanket@openlinksfoundation.org", name: "Sanket Sapkal", title: "IT Ops Associate", tag: "Associate" },
          { id: "aryan", email: "aryan@openlinksfoundation.org", name: "Aryan J Kadhikhaye", title: "IT Operations Associate", tag: "Associate" },
          { id: "riya", email: "riya@openlinksfoundation.org", name: "Riya Demapure", title: "IT Ops Associate", tag: "Associate" },
          { id: "prajakta", email: "prajakta@openlinksfoundation.org", name: "Prajakta Nakade", title: "IT Ops Associate", tag: "Associate" },
          { id: "alisha", email: "alisha@openlinksfoundation.org", name: "Alisha R Khandare", title: "Associate - IT Ops", tag: "Associate" },
          { id: "ishwari-g", email: "ishwari.02.olf@gmail.com", name: "Ishwari Gaikwad", title: "IT Ops Intern", tag: "Intern" },
          { id: "trupti", email: "trupti@openlinksfoundation.org", name: "Trupti Salve", title: "IT Ops Intern", tag: "Intern" }
        ]
      },
      "prog-insights": {
        leadRoleId: "prog-insights",
        leadEmail: "prashant@openlinksfoundation.org",
        leadFallback: { id: "prashant", name: "Prashant Bhondve", title: "Manager — Program Insights", reportingManager: "Vishvajit G Pawar" },
        leadMatcher: e => matchesRoleHolder(e, "prog-insights"),
        memberMatcher: e => {
          const dept = getEmpDept(e).toLowerCase(), desig = getEmpDesig(e).toLowerCase(), mgr = getEmpMgrRef(e);
          if (dept === "admin" || dept === "accounts" || dept === "finance" || dept.includes("governance") || dept.includes("it ops") || dept.includes("product")) return false;
          if (matchesRoleHolder(e, "finance") || matchesRoleHolder(e, "office-admin") || matchesRoleHolder(e, "prog-gov")) return false;
          return dept.includes("insight") || desig.includes("insight") || mgr.startsWith("prashant@") ||
                 (desig.includes("analyst") && (dept === "" || dept.includes("data") || dept.includes("research") || dept.includes("m&e")));
        },
        excludeMember: e => matchesRoleHolder(e, "finance") || matchesRoleHolder(e, "office-admin"),
        fallbackMembers: (subDepts["prog-insights"] && subDepts["prog-insights"].analysts) || []
      },
      "prod-enable": {
        leadRoleId: "prod-enable",
        leadEmail: "bharat@openlinksfoundation.org",
        leadFallback: { id: "bharat", name: "Bharat Sinha", title: "Department Head — Product Enablement", reportingManager: "Vishvajit G Pawar" },
        leadMatcher: e => matchesRoleHolder(e, "prod-enable"),
        memberMatcher: e => {
          const dept = getEmpDept(e).toLowerCase(), desig = getEmpDesig(e).toLowerCase(), mgr = getEmpMgrRef(e);
          return dept.includes("product enablement") || desig.includes("product enablement") || mgr.startsWith("bharat@") || mgr.startsWith("rameshwar@");
        },
        fallbackMembers: []
      },
      "curations": {
        leadRoleId: null,
        leadEmail: "vaidehi@openlinksfoundation.org",
        leadFallback: { id: "curation-lead", name: "Vaidehi M Shhalu", title: "Curations Manager", reportingManager: "Vishvajit G Pawar" },
        leadMatcher: e => matchesRoleHolder(e, "curation-lead"),
        memberMatcher: e => {
          const dept = getEmpDept(e).toLowerCase(), desig = getEmpDesig(e).toLowerCase(), mgr = getEmpMgrRef(e);
          if (mgr.startsWith("rameshwar@") || mgr.startsWith("bharat@")) return false;
          return dept.includes("content") || dept.includes("curation") || desig.includes("content") || desig.includes("curation") || mgr.startsWith("vaidehi@");
        },
        excludeMember: e => getEmpMgrRef(e).startsWith("rameshwar@") || getEmpMgrRef(e).startsWith("bharat@"),
        fallbackMembers: [
          ...((subDepts.curations && subDepts.curations.contentTeam) || []),
          ...((subDepts.curations && subDepts.curations.curationTeam) || [])
        ]
      },
      "partnerships": {
        leadRoleId: "partnership-mgr",
        leadEmail: "sowmya@openlinksfoundation.org",
        leadFallback: { id: "sowmya", name: "Sowmya Srinivasan", title: "Partnerships Manager", reportingManager: "Sanjay Dalmia" },
        leadMatcher: e => matchesRoleHolder(e, "partnership-mgr"),
        memberMatcher: e => {
          const dept = getEmpDept(e).toLowerCase(), desig = getEmpDesig(e).toLowerCase(), mgr = getEmpMgrRef(e);
          if (dept.includes("content") || dept.includes("curation")) return false;
          return dept.includes("fundrais") || dept.includes("partnership") || dept.includes("reporting & research") ||
                 desig.includes("partnership") || desig.includes("founder's office") || desig.includes("grant") ||
                 mgr.startsWith("sowmya@");
        },
        excludeMember: e => {
          const dept = getEmpDept(e).toLowerCase();
          return dept.includes("content") || dept.includes("curation");
        },
        fallbackMembers: (subDepts.partnerships && subDepts.partnerships.members) || []
      },
      "community-marketing": {
        leadRoleId: "marketing-mgr",
        leadEmail: "vaibhavi@openlinksfoundation.org",
        leadFallback: { id: "vaibhavi", name: "Vaibhavi Ratish Kumar", title: "Manager — Community Marketing", reportingManager: "Reena Dalmia" },
        leadMatcher: e => matchesRoleHolder(e, "marketing-mgr"),
        memberMatcher: e => {
          const dept = getEmpDept(e).toLowerCase(), desig = getEmpDesig(e).toLowerCase(), mgr = getEmpMgrRef(e);
          return dept.includes("marketing") || dept.includes("communications") || desig.includes("communications") || mgr.startsWith("vaibhavi@");
        },
        fallbackMembers: (subDepts["community-marketing"] && subDepts["community-marketing"].members) || []
      }
    };
  }

  function isExecutiveOrPillarHead(emp) {
    return ["ceo", "cos", "coo", "strategy", "platform", "community", "head-partnership"].some(r => matchesRoleHolder(emp, r));
  }

  function discoverSubDeptData(subDeptId) {
    const configs = getSubDeptConfigs();
    const cfg = configs[subDeptId];
    if (!cfg) return { lead: null, members: [], activeCount: 0, inactiveWithReportees: [] };

    const poolIdx = buildPoolIndex();
    if (!hasLiveFirestoreEmployees) {
      const lead = {
        status: "active",
        id: cfg.leadFallback.id,
        roleId: cfg.leadRoleId || cfg.leadFallback.id,
        name: cfg.leadFallback.name,
        title: cfg.leadFallback.title,
        email: cfg.leadEmail,
        reportingManager: cfg.leadFallback.reportingManager
      };
      const members = (cfg.fallbackMembers || []).map(m => ({
        id: m.id,
        name: m.name,
        email: m.email || "",
        title: m.title || "Associate",
        dept: m.dept || "",
        reportingManager: m.reportingManager || lead.name,
        mgrRef: String(m.reportingManager || cfg.leadEmail || "").trim().toLowerCase(),
        tag: m.tag || "Associate"
      }));
      return { lead, members, activeCount: 1 + members.length, inactiveWithReportees: [] };
    }

    const activeLead = poolIdx.active.find(cfg.leadMatcher) || null;
    const inactiveLead = !activeLead ? (poolIdx.inactive.find(cfg.leadMatcher) || null) : null;

    const memberMap = new Map();
    const mgrRefs = new Set([cfg.leadEmail.toLowerCase()]);
    if (activeLead) {
      if (getEmpEmail(activeLead)) mgrRefs.add(getEmpEmail(activeLead));
      if (getEmpName(activeLead)) mgrRefs.add(getEmpName(activeLead).toLowerCase());
    }
    if (inactiveLead) {
      if (getEmpEmail(inactiveLead)) mgrRefs.add(getEmpEmail(inactiveLead));
      if (getEmpName(inactiveLead)) mgrRefs.add(getEmpName(inactiveLead).toLowerCase());
    }

    const addMember = (emp) => {
      if (!emp || !isActiveEmployee(emp)) return false;
      if (activeLead && emp.id === activeLead.id) return false;
      if (isExecutiveOrPillarHead(emp) && (!activeLead || emp.id !== activeLead.id)) return false;
      if (cfg.excludeMember && cfg.excludeMember(emp)) return false;
      const key = emp.id || getEmpEmail(emp) || getEmpName(emp);
      if (memberMap.has(key)) return false;
      memberMap.set(key, emp);
      if (getEmpEmail(emp)) mgrRefs.add(getEmpEmail(emp));
      if (getEmpName(emp)) mgrRefs.add(getEmpName(emp).toLowerCase());
      return true;
    };

    for (const e of poolIdx.active) {
      if (cfg.memberMatcher(e)) addMember(e);
    }

    const inactiveDeptManagers = poolIdx.inactive.filter(e =>
      (!inactiveLead || e.id !== inactiveLead.id) &&
      !isExecutiveOrPillarHead(e) &&
      (!cfg.excludeMember || !cfg.excludeMember(e)) &&
      (cfg.memberMatcher(e) || mgrRefs.has(getEmpMgrRef(e)))
    );
    for (const im of inactiveDeptManagers) {
      if (getEmpEmail(im)) mgrRefs.add(getEmpEmail(im));
      if (getEmpName(im)) mgrRefs.add(getEmpName(im).toLowerCase());
    }

    let changed = true;
    let guard = 0;
    while (changed && guard < 10) {
      changed = false;
      guard++;
      for (const e of poolIdx.active) {
        if (mgrRefs.has(getEmpMgrRef(e))) {
          if (addMember(e)) changed = true;
        }
      }
    }

    const activeMembersList = [...memberMap.values()];
    const fallbackMgrName = activeLead ? getEmpName(activeLead) : "Vacant (Interim)";
    const members = activeMembersList.map(e => toMemberObj(e, fallbackMgrName));

    const inactiveWithReportees = [];
    for (const im of inactiveDeptManagers) {
      const imEmail = getEmpEmail(im);
      const imName = getEmpName(im).toLowerCase();
      const kids = members.filter(m => m.mgrRef === imEmail || (imName && m.mgrRef === imName));
      if (kids.length > 0) {
        inactiveWithReportees.push({ inactiveEmp: im, reportees: kids });
      }
    }

    let lead = null;
    if (activeLead) {
      lead = {
        status: "active",
        id: activeLead.id,
        roleId: cfg.leadRoleId || activeLead.id,
        name: getEmpName(activeLead),
        title: getEmpDesig(activeLead) || cfg.leadFallback.title,
        email: getEmpEmail(activeLead),
        reportingManager: resolveManagerName(activeLead, cfg.leadFallback.reportingManager),
        raw: activeLead
      };
    } else if (members.length > 0) {
      lead = {
        status: "vacant-interim",
        id: `vacant-${subDeptId}`,
        roleId: `vacant-${subDeptId}`,
        name: "Vacant (Interim)",
        title: (inactiveLead && getEmpDesig(inactiveLead)) || cfg.leadFallback.title,
        email: cfg.leadEmail,
        reportingManager: inactiveLead ? resolveManagerName(inactiveLead, cfg.leadFallback.reportingManager) : cfg.leadFallback.reportingManager
      };
    }

    const activeCount = (lead && lead.status === "active" ? 1 : 0) + members.length;
    return { lead, members, activeCount, inactiveWithReportees };
  }

  function switchOrgView(view) {
    activeOrgView = view || "org";
    renderTree();
    updateHeaderForOrgView();
    scheduleConnectorUpdate();
    if (searchQuery) {
      const allMatched = Array.from(document.querySelectorAll(".tp-matched, .tp-matched-row")).filter(el => {
        if (el.classList.contains("tp-district-card") && el.querySelector(".tp-matched-row")) return false;
        return true;
      });
      const summaryEl = document.getElementById("tpSearchSummary");
      const summaryText = document.getElementById("tpSearchSummaryText");
      if (summaryEl && summaryText) {
        summaryEl.style.display = "flex";
        summaryText.textContent = `Found ${allMatched.length} match(es) for "${searchQuery}"`;
      }
    }
  }

  function updateHeaderForOrgView() {
    const isRootOrg = activeOrgView === "org";
    const segControl = document.querySelector(".tp-segmented-control");
    const divBar = document.getElementById("tpDivisionBar");
    const totalBadge = document.getElementById("tpTotalCountBadge");
    const subtitle = document.querySelector("#tpSmartGoalsView .tp-subtitle");
    const btnGroup = document.querySelector("#tpSmartGoalsView .tp-btn-group");

    if (segControl) segControl.style.display = activeOrgView === "program-impl" ? "inline-flex" : "none";
    if (divBar) divBar.style.display = activeOrgView === "program-impl" ? "flex" : "none";
    if (btnGroup) btnGroup.style.display = activeOrgView === "program-impl" ? "flex" : "none";

    if (isRootOrg) {
      if (totalBadge) {
        const renderedCards = document.querySelectorAll("#tpOrgRootWrap .tp-card-org");
        const count = renderedCards.length || 0;
        totalBadge.textContent = `Whole Organization · ${count} Key Roles`;
      }
      if (subtitle) subtitle.textContent = "Executive leadership, 5 organization pillars, and department scorecards";
    } else if (activeOrgView === "itops") {
      if (totalBadge) totalBadge.textContent = `IT Operations · ${discoverSubDeptData("itops").activeCount} Staff`;
      if (subtitle) subtitle.textContent = "IT Operations hierarchy, technical leads, associates, and interns";
    } else if (activeOrgView === "prog-insights") {
      if (totalBadge) totalBadge.textContent = `Program Insights · ${discoverSubDeptData("prog-insights").activeCount} Staff`;
      if (subtitle) subtitle.textContent = "Program Insights leadership, data analysts, and scorecards";
    } else if (activeOrgView === "prod-enable") {
      if (totalBadge) totalBadge.textContent = `Product Enablement · ${discoverSubDeptData("prod-enable").activeCount} Staff`;
      if (subtitle) subtitle.textContent = "Product enablement leadership, content operations, and scorecards";
    } else if (activeOrgView === "curations") {
      if (totalBadge) totalBadge.textContent = `Content & Curations · ${discoverSubDeptData("curations").activeCount} Staff`;
      if (subtitle) subtitle.textContent = "Content production, educational taxonomy, and pedagogical curation";
    } else if (activeOrgView === "partnerships") {
      if (totalBadge) totalBadge.textContent = `Partnerships & Founder's Office · ${discoverSubDeptData("partnerships").activeCount} Staff`;
      if (subtitle) subtitle.textContent = "Donor engagement, grant servicing, proposal development, and executive initiatives";
    } else if (activeOrgView === "community-marketing") {
      if (totalBadge) totalBadge.textContent = `Community Marketing & Communications · ${discoverSubDeptData("community-marketing").activeCount} Staff`;
      if (subtitle) subtitle.textContent = "Field impact storytelling, digital communications, research briefs, and campaigns";
    } else if (activeOrgView === "program-impl") {
      updateCounts();
      if (subtitle) subtitle.textContent = "State-to-district operational hierarchy, commitments, and editable scorecards";
    }
  }



  function renderOrgRootView() {
    const data = window.OLF_ORGCHART_DATA || {};
    const tree = data.tree || {};
    const ceo = tree.ceo || { name: "Sanjay Dalmia", title: "CEO", roleId: "ceo" };
    const strategy = tree.strategy || { name: "Rajeev Kumar", title: "Strategy & Network", roleId: "strategy" };
    const pillars = tree.pillars || [];
    const poolIdx = buildPoolIndex();
    const placedActiveIds = new Set();
    const roleToPillar = new Map();
    const empRefToPillar = new Map();

    function markPlaced(emp, pillarId) {
      if (!emp) return;
      if (emp.id) placedActiveIds.add(emp.id);
      if (pillarId) {
        if (getEmpEmail(emp)) empRefToPillar.set(getEmpEmail(emp), pillarId);
        if (getEmpName(emp)) empRefToPillar.set(getEmpName(emp).toLowerCase(), pillarId);
      }
    }

    for (const e of poolIdx.active) {
      if (isProgramImplementation(e)) markPlaced(e, "col-coo");
    }

    const subDeptCache = {};
    for (const p of pillars) {
      if (p.head && p.head.roleId) roleToPillar.set(p.head.roleId, p.id);
      for (const node of (p.nodes || [])) {
        if (node.roleId) roleToPillar.set(node.roleId, p.id);
        if (node.isSubDept && node.subDeptId) {
          const sub = discoverSubDeptData(node.subDeptId);
          subDeptCache[node.subDeptId] = sub;
          if (sub.lead && sub.lead.raw) markPlaced(sub.lead.raw, p.id);
          sub.members.forEach(m => { if (m.raw) markPlaced(m.raw, p.id); });
        }
      }
    }

    const ceoActive = getLiveRoleHolder("ceo");
    const stratActive = getLiveRoleHolder("strategy");
    if (ceoActive) markPlaced(ceoActive, null);
    if (stratActive) markPlaced(stratActive, null);

    const pillarResolved = pillars.map(p => {
      const head = p.head || {};
      const headActive = getLiveRoleHolder(head.roleId);
      const headInactive = !headActive ? getInactiveRoleHolder(head.roleId) : null;
      if (headActive) markPlaced(headActive, p.id);

      const resolvedNodes = [];
      for (const node of (p.nodes || [])) {
        if (node.isProgramTree) {
          resolvedNodes.push({ kind: "program-tree", node });
        } else if (node.isSubDept) {
          const sub = subDeptCache[node.subDeptId] || discoverSubDeptData(node.subDeptId);
          if (hasLiveFirestoreEmployees && !sub.lead && sub.members.length === 0) continue;
          resolvedNodes.push({ kind: "sub-dept", node, sub });
        } else {
          const liveEmp = getLiveRoleHolder(node.roleId);
          if (liveEmp) {
            markPlaced(liveEmp, p.id);
            resolvedNodes.push({ kind: "role-active", node, emp: liveEmp });
          } else if (hasLiveFirestoreEmployees) {
            const inactEmp = getInactiveRoleHolder(node.roleId);
            const refs = inactEmp ? [getEmpEmail(inactEmp), getEmpName(inactEmp)] : [node.name];
            const reportees = getActiveReporteesFor(refs, poolIdx);
            if (reportees.length > 0) {
              resolvedNodes.push({ kind: "role-vacant", node, inactEmp });
            }
          } else {
            resolvedNodes.push({ kind: "role-fallback", node });
          }
        }
      }

      return { pillar: p, head, headActive, headInactive, resolvedNodes, extraCards: [] };
    });

    if (hasLiveFirestoreEmployees) {
      function inferPillarForEmp(emp) {
        let curr = emp;
        const seen = new Set();
        let depth = 0;
        while (curr && depth < 10) {
          const idKey = curr.id || getEmpEmail(curr) || getEmpName(curr);
          if (seen.has(idKey)) break;
          seen.add(idKey);

          const mgrRef = getEmpMgrRef(curr);
          if (!mgrRef) break;
          if (empRefToPillar.has(mgrRef)) return empRefToPillar.get(mgrRef);

          const mgrEmp = poolIdx.activeByEmail.get(mgrRef) || poolIdx.activeByName.get(mgrRef) ||
                         poolIdx.inactiveByEmail.get(mgrRef) || poolIdx.inactiveByName.get(mgrRef);
          if (!mgrEmp) break;
          for (const [rId, pId] of roleToPillar.entries()) {
            if (matchesRoleHolder(mgrEmp, rId)) return pId;
          }
          curr = mgrEmp;
          depth++;
        }
        const dept = `${getEmpDept(emp)} ${getEmpDesig(emp)}`.toLowerCase();
        if (/fundrais|partner|donor/.test(dept)) return "col-fundraising";
        if (/finance|account|admin|cos|chief of staff/.test(dept)) return "col-cos";
        if (/platform|tech|software|product|it\s*ops/.test(dept)) return "col-platform";
        if (/community|lifeskill|event|market|communicat/.test(dept)) return "col-community";
        return "col-coo";
      }

      const pillarById = new Map(pillarResolved.map(pr => [pr.pillar.id, pr]));
      const vacantMgrRendered = new Set();

      for (const emp of poolIdx.active) {
        if (placedActiveIds.has(emp.id)) continue;
        const targetPillarId = inferPillarForEmp(emp);
        const targetPr = pillarById.get(targetPillarId) || pillarResolved[2] || pillarResolved[0];
        if (!targetPr) continue;

        const mgrRef = getEmpMgrRef(emp);
        const inactMgr = mgrRef ? (poolIdx.inactiveByEmail.get(mgrRef) || poolIdx.inactiveByName.get(mgrRef)) : null;
        if (inactMgr) {
          const vKey = `${targetPr.pillar.id}:${inactMgr.id || mgrRef}`;
          if (!vacantMgrRendered.has(vKey)) {
            vacantMgrRendered.add(vKey);
            targetPr.extraCards.push({
              isVacant: true,
              roleId: `vacant-${slugify(inactMgr.id || mgrRef)}`,
              name: "Vacant (Interim)",
              title: getEmpDesig(inactMgr) || "Manager (Vacant / Interim)",
              reportingManager: resolveManagerName(inactMgr, targetPr.headActive ? getEmpName(targetPr.headActive) : "")
            });
          }
        }

        const fallbackMgr = targetPr.headActive ? getEmpName(targetPr.headActive) : "Leadership";
        targetPr.extraCards.push({
          isVacant: false,
          roleId: emp.id || slugify(getEmpName(emp)),
          name: getEmpName(emp),
          title: getEmpDesig(emp) || getEmpDept(emp) || "Staff",
          reportingManager: resolveManagerName(emp, fallbackMgr)
        });
        markPlaced(emp, targetPr.pillar.id);
      }
    }

    const strategyReportees = stratActive ? [] : (hasLiveFirestoreEmployees ? getActiveReporteesFor([strategy.name, "rajeev@openlinksfoundation.org"], poolIdx) : []);
    const showStrategy = stratActive || !hasLiveFirestoreEmployees || strategyReportees.length > 0;
    const strategyName = stratActive ? getEmpName(stratActive) : (hasLiveFirestoreEmployees ? "Vacant (Interim)" : strategy.name);
    const strategyRoleId = (!stratActive && hasLiveFirestoreEmployees) ? "vacant-strategy" : "strategy";

    const ceoReportees = ceoActive ? [] : (hasLiveFirestoreEmployees ? getActiveReporteesFor([ceo.name, "sanjay@openlinksfoundation.org"], poolIdx) : []);
    const showCeo = ceoActive || !hasLiveFirestoreEmployees || ceoReportees.length > 0;
    const ceoName = ceoActive ? getEmpName(ceoActive) : (hasLiveFirestoreEmployees ? "Vacant (Interim)" : ceo.name);
    const ceoRoleId = (!ceoActive && hasLiveFirestoreEmployees) ? "vacant-ceo" : "ceo";

    const opTree = window.TEAM_PERFORMANCE_TREE || dynamicTree || {};
    const progStates = [opTree.stateLead, opTree.chRoot, opTree.mpRoot, opTree.brRoot].filter(Boolean);
    const progPMs = progStates.reduce((acc, s) => acc + (s.pmsCount || 0), 0);
    const progPOs = progStates.reduce((acc, s) => acc + (s.posCount || 0), 0);
    const progLabel = progStates.length ? `${progStates.length} States · ${progPMs} PMs · ${progPOs} POs` : "4 States · Program Hierarchy";

    let html = `
      <div class="tp-org-root-wrap" id="tpOrgRootWrap">
        <!-- L0: Strategy & Network + CEO -->
        <div class="tp-org-l0-row">
          ${showStrategy ? `
          <div class="tp-card tp-card-org tp-card-strategy ${!stratActive && hasLiveFirestoreEmployees ? "tp-card-interim" : ""}" id="n-strategy" onclick="window.TeamPerformance.openModal('${escAttrJs(strategyRoleId)}', '${escAttrJs(strategy.title)}', '${escAttrJs(strategyName)}', '')">
            <div class="tp-card-header">
              <span class="tp-org-pill-tag" style="background:rgba(26,133,119,0.12);color:#0D6B5E;">Strategic Partner</span>
              <button type="button" class="tp-card-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(strategyRoleId)}', '${escAttrJs(strategy.title)}', '${escAttrJs(strategyName)}', '')">Details →</button>
            </div>
            <div class="tp-card-name">${esc(strategyName)}</div>
            <div class="tp-card-role-label">${esc(strategy.title)}</div>
            <div class="tp-card-sub">Adviser &amp; Network Development</div>
          </div>` : ""}

          ${showCeo ? `
          <div class="tp-card tp-card-org tp-card-ceo ${!ceoActive && hasLiveFirestoreEmployees ? "tp-card-interim" : ""}" id="n-ceo" onclick="window.TeamPerformance.openModal('${escAttrJs(ceoRoleId)}', '${escAttrJs(ceo.title)}', '${escAttrJs(ceoName)}', '')">
            <div class="tp-card-header">
              <span class="tp-org-pill-tag" style="background:rgba(217,119,6,0.14);color:#B45309;">Executive Lead</span>
              <button type="button" class="tp-card-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(ceoRoleId)}', '${escAttrJs(ceo.title)}', '${escAttrJs(ceoName)}', '')">Details →</button>
            </div>
            <div class="tp-card-name">${esc(ceoName)}</div>
            <div class="tp-card-role-label">${esc(ceo.title)}</div>
            <div class="tp-card-sub">Open Links Foundation</div>
          </div>` : ""}
        </div>

        <!-- L1: 5 Pillars Row -->
        <div class="tp-org-l1-row" id="tpOrgL1Row">
    `;

    for (const pr of pillarResolved) {
      const p = pr.pillar;
      const head = pr.head;
      const headEmp = pr.headActive;
      const hasChildren = pr.resolvedNodes.length > 0 || pr.extraCards.length > 0;
      const headVacant = !headEmp && hasLiveFirestoreEmployees;
      const headReportees = headVacant && pr.headInactive
        ? getActiveReporteesFor([getEmpEmail(pr.headInactive), getEmpName(pr.headInactive)], poolIdx)
        : [];
      const showHead = Boolean(headEmp) || !hasLiveFirestoreEmployees || hasChildren || headReportees.length > 0;

      const headName = headEmp ? getEmpName(headEmp) : (hasLiveFirestoreEmployees ? "Vacant (Interim)" : head.name);
      const headRoleId = headVacant ? `vacant-${head.roleId}` : head.roleId;
      const interimTag = (head.interim || headVacant) ? `<span class="tp-badge-interim">Interim</span>` : "";
      const headMgr = headEmp ? resolveManagerName(headEmp, "") : (pr.headInactive ? resolveManagerName(pr.headInactive, "") : (head.reportingManager || ""));
      const headMgrHtml = headMgr ? `<div class="tp-card-sub" style="font-size:11px;color:#64748B;margin-top:2px;">Reports to: ${esc(headMgr)}</div>` : "";

      html += `
        <div class="tp-org-col" id="${esc(p.id)}">
          <div class="tp-org-col-title">${esc(p.title)}</div>

          ${showHead ? `
          <!-- Pillar Head Card -->
          <div class="tp-card tp-card-org tp-card-head ${headVacant ? "tp-card-interim" : ""}" id="${esc(head.id)}" onclick="window.TeamPerformance.openModal('${escAttrJs(headRoleId)}', '${escAttrJs(head.title)}', '${escAttrJs(headName)}', '${escAttrJs(headMgr)}')">
            <div class="tp-card-header" style="justify-content:flex-end;">
              <button type="button" class="tp-card-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(headRoleId)}', '${escAttrJs(head.title)}', '${escAttrJs(headName)}', '${escAttrJs(headMgr)}')">Details →</button>
            </div>
            <div class="tp-card-name">${esc(headName)} ${interimTag}</div>
            <div class="tp-card-role-label">${esc(head.title)}</div>
            ${headMgrHtml}
          </div>` : ""}

          <!-- Subordinate Nodes -->
          <div class="tp-org-subnodes-wrap">
      `;

      for (const item of pr.resolvedNodes) {
        const node = item.node;
        if (item.kind === "program-tree") {
          html += `
            <div class="tp-card tp-card-org tp-card-drilldown tp-card-prog-impl" id="${esc(node.id)}" onclick="window.TeamPerformance.switchOrgView('program-impl')">
              <div class="tp-card-header">
                <span class="tp-org-pill-tag" style="background:#EFF6FF;color:#1D4ED8;">Field Network</span>
                <span style="font-size:11px;font-weight:700;color:#2563EB;">Hierarchy ➔</span>
              </div>
              <div class="tp-card-name">${esc(node.title)}</div>
              <div class="tp-card-role-label">${esc(progLabel)}</div>
              <div class="tp-card-sub" style="margin-bottom:8px;">Maharashtra, Chhattisgarh, MP, Bihar</div>
              <button type="button" class="tp-btn-drilldown" onclick="event.stopPropagation();window.TeamPerformance.switchOrgView('program-impl')">
                View Field Hierarchy →
              </button>
            </div>
          `;
        } else if (item.kind === "sub-dept") {
          const sub = item.sub;
          const subLead = sub.lead;
          const isSubVacant = !subLead || subLead.status !== "active";
          const nodeName = subLead ? subLead.name : "Vacant (Interim)";
          const nodeRoleId = subLead ? subLead.roleId : `vacant-${node.subDeptId}`;
          const nodeInterim = (node.interim || isSubVacant) ? `<span class="tp-badge-interim">Interim</span>` : "";

          html += `
            <div class="tp-card tp-card-org tp-card-drilldown ${isSubVacant ? "tp-card-interim" : ""}" id="${esc(node.id)}" onclick="window.TeamPerformance.switchOrgView('${escAttrJs(node.subDeptId)}')">
              <div class="tp-card-header">
                <span class="tp-org-pill-tag" style="background:#F0FDF4;color:#15803D;">Department</span>
                <button type="button" class="tp-card-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(nodeRoleId)}', '${escAttrJs(node.title)}', '${escAttrJs(nodeName)}', '${escAttrJs((subLead && subLead.reportingManager) || "")}')">Details →</button>
              </div>
              <div class="tp-card-name">${esc(nodeName)} ${nodeInterim}</div>
              <div class="tp-card-role-label">${esc(node.title)} (${sub.activeCount} Staff)</div>
              <div style="margin-top:8px;">
                <button type="button" class="tp-btn-drilldown" onclick="event.stopPropagation();window.TeamPerformance.switchOrgView('${escAttrJs(node.subDeptId)}')">
                  View Team →
                </button>
              </div>
            </div>
          `;
        } else {
          const isVacant = item.kind === "role-vacant";
          const liveEmp = item.emp;
          const nodeName = isVacant ? "Vacant (Interim)" : (liveEmp ? getEmpName(liveEmp) : resolveLiveEmployeeName(node.roleId, node.name));
          const cardRoleId = isVacant ? `vacant-${node.roleId}` : node.roleId;
          const nodeInterim = (node.interim || isVacant) ? `<span class="tp-badge-interim">Interim</span>` : "";
          const liveMgr = liveEmp ? resolveManagerName(liveEmp, "") : (item.inactEmp ? resolveManagerName(item.inactEmp, "") : (node.reportingManager || ""));
          const mgrHtml = liveMgr ? `<div class="tp-card-sub" style="font-size:11px;color:#64748B;margin-top:2px;">Reports to: ${esc(liveMgr)}</div>` : "";

          html += `
            <div class="tp-card tp-card-org tp-card-subnode ${isVacant ? "tp-card-interim" : ""}" id="${esc(node.id)}" onclick="window.TeamPerformance.openModal('${escAttrJs(cardRoleId)}', '${escAttrJs(node.title)}', '${escAttrJs(nodeName)}', '${escAttrJs(liveMgr)}')">
              <div class="tp-card-header">
                <span class="tp-org-pill-tag">Role</span>
                <button type="button" class="tp-card-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(cardRoleId)}', '${escAttrJs(node.title)}', '${escAttrJs(nodeName)}', '${escAttrJs(liveMgr)}')">Details →</button>
              </div>
              <div class="tp-card-name">${esc(nodeName)} ${nodeInterim}</div>
              <div class="tp-card-role-label">${esc(node.title)}</div>
              ${mgrHtml}
            </div>
          `;
        }
      }

      for (const ex of pr.extraCards) {
        const mgrHtml = ex.reportingManager ? `<div class="tp-card-sub" style="font-size:11px;color:#64748B;margin-top:2px;">Reports to: ${esc(ex.reportingManager)}</div>` : "";
        html += `
          <div class="tp-card tp-card-org tp-card-subnode ${ex.isVacant ? "tp-card-interim" : ""}" onclick="window.TeamPerformance.openModal('${escAttrJs(ex.roleId)}', '${escAttrJs(ex.title)}', '${escAttrJs(ex.name)}', '${escAttrJs(ex.reportingManager)}')">
            <div class="tp-card-header">
              <span class="tp-org-pill-tag">${ex.isVacant ? "Interim" : "Staff"}</span>
              <button type="button" class="tp-card-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(ex.roleId)}', '${escAttrJs(ex.title)}', '${escAttrJs(ex.name)}', '${escAttrJs(ex.reportingManager)}')">Details →</button>
            </div>
            <div class="tp-card-name">${esc(ex.name)} ${ex.isVacant ? `<span class="tp-badge-interim">Interim</span>` : ""}</div>
            <div class="tp-card-role-label">${esc(ex.title)}</div>
            ${mgrHtml}
          </div>
        `;
      }

      html += `
          </div>
        </div>
      `;
    }

    html += `
        </div>
      </div>
    `;

    return html;
  }

  function renderSubDeptLeadCard(lead, borderHex, shadowRgba, badgeStyle, badgeLabel, fallbackParent) {
    if (!lead) return "";
    const isVacant = lead.status !== "active";
    const mgr = lead.reportingManager || fallbackParent;
    return `
      <div style="display:flex;justify-content:center;margin-bottom:32px;width:100%;">
        <div class="tp-card tp-card-org ${isVacant ? "tp-card-interim" : ""}" style="width:320px;border-color:${borderHex};box-shadow:0 6px 20px -2px ${shadowRgba};" onclick="window.TeamPerformance.openModal('${escAttrJs(lead.roleId)}', '${escAttrJs(lead.title)}', '${escAttrJs(lead.name)}', '${escAttrJs(mgr)}')">
          <div class="tp-card-header">
            <span class="tp-org-pillar-badge" style="${badgeStyle}">${esc(badgeLabel)}</span>
            <button type="button" class="tp-card-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(lead.roleId)}', '${escAttrJs(lead.title)}', '${escAttrJs(lead.name)}', '${escAttrJs(mgr)}')">Details →</button>
          </div>
          <div class="tp-card-name">${esc(lead.name)} ${isVacant ? `<span class="tp-badge-interim">Interim</span>` : ""}</div>
          <div class="tp-card-role-label">${esc(lead.title)}</div>
          <div class="tp-card-sub" style="font-size:11.5px;color:#0D9488;margin-top:6px;font-weight:600;">Reports to: ${esc(mgr)}</div>
        </div>
      </div>
    `;
  }

  function renderSubDeptMemberCard(m, defaultMgrName) {
    const mgr = m.reportingManager || defaultMgrName;
    const roleId = m.id || slugify(m.name);
    return `
      <div class="tp-card tp-card-org" style="cursor:pointer;" onclick="window.TeamPerformance.openModal('${escAttrJs(roleId)}', '${escAttrJs(m.title)}', '${escAttrJs(m.name)}', '${escAttrJs(mgr)}')">
        <div class="tp-card-header">
          <span class="tp-org-pill-tag">${esc(m.tag || "Associate")}</span>
          <button type="button" class="tp-card-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(roleId)}', '${escAttrJs(m.title)}', '${escAttrJs(m.name)}', '${escAttrJs(mgr)}')">Details →</button>
        </div>
        <div class="tp-card-name">${esc(m.name)}</div>
        <div class="tp-card-role-label">${esc(m.title)}</div>
        <div class="tp-card-sub" style="font-size:11px;color:#64748B;margin-top:4px;">Reports to: ${esc(mgr)}</div>
      </div>
    `;
  }

  function renderItOpsTree() {
    const sub = discoverSubDeptData("itops");
    const lead = sub.lead;
    const leadName = lead ? lead.name : "Vacant (Interim)";
    const members = sub.members || [];

    const hasSubReportees = new Set(members.map(m => m.mgrRef).filter(Boolean));
    const activeTrackLeads = members.filter(m => {
      const isLeadTitle = /technical\s*lead|team\s*lead/i.test(m.title);
      const hasKids = (m.email && hasSubReportees.has(m.email)) || hasSubReportees.has(m.name.toLowerCase());
      return isLeadTitle || hasKids;
    });

    const tracks = [];
    const placedMemberIds = new Set();

    activeTrackLeads.forEach((tl, idx) => {
      placedMemberIds.add(tl.id);
      const tlEm = tl.email;
      const tlNm = tl.name.toLowerCase();
      const kids = members.filter(m => m.id !== tl.id && (m.mgrRef === tlEm || m.mgrRef === tlNm));
      kids.forEach(k => placedMemberIds.add(k.id));
      tracks.push({
        color: idx % 2 === 0 ? "#2563EB" : "#8B5CF6",
        lead: { status: "active", roleId: tl.id, name: tl.name, title: tl.title, reportingManager: tl.reportingManager || leadName },
        members: kids
      });
    });

    (sub.inactiveWithReportees || []).forEach(inactEntry => {
      const im = inactEntry.inactiveEmp;
      const kids = inactEntry.reportees.filter(k => !placedMemberIds.has(k.id));
      if (!kids.length) return;
      kids.forEach(k => placedMemberIds.add(k.id));
      tracks.push({
        color: "#F59E0B",
        lead: { status: "vacant-interim", roleId: `vacant-${slugify(im.id || getEmpEmail(im))}`, name: "Vacant (Interim)", title: getEmpDesig(im) || "Technical Lead (Vacant / Interim)", reportingManager: leadName },
        members: kids
      });
    });

    const directTeam = members.filter(m => !placedMemberIds.has(m.id));
    if (directTeam.length > 0) {
      tracks.push({
        color: "#0D9488",
        lead: null,
        groupTitle: `IT Operations Team (${directTeam.length})`,
        members: directTeam
      });
    }

    return `
      <div class="tp-subdept-container">
        <div class="tp-org-breadcrumb-bar">
          <button type="button" class="tp-btn-back-org" onclick="window.TeamPerformance.switchOrgView('org')">
            ← Entire Organization
          </button>
          <span class="tp-org-breadcrumb-sep">/</span>
          <span class="tp-org-breadcrumb-current">IT Operations — ${esc(leadName)}</span>
        </div>

        ${renderSubDeptLeadCard(lead, "#38BDF8", "rgba(56,189,248,0.15)", "", "IT Ops Head", "Craig H Dsouza")}

        <div class="tp-subdept-grid">
          ${tracks.length ? tracks.map(tr => `
            <div class="tp-subdept-group">
              <div class="tp-subdept-group-title">
                <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${tr.color};"></span>
                ${tr.lead ? `Technical Lead: ${esc(tr.lead.name)}` : esc(tr.groupTitle)}
              </div>
              <div class="tp-org-subnodes-wrap">
                ${tr.lead ? `
                  <div class="tp-card tp-card-org ${tr.lead.status !== "active" ? "tp-card-interim" : ""}" onclick="window.TeamPerformance.openModal('${escAttrJs(tr.lead.roleId)}', '${escAttrJs(tr.lead.title)}', '${escAttrJs(tr.lead.name)}', '${escAttrJs(tr.lead.reportingManager)}')">
                    <div class="tp-card-header"><span class="tp-org-pill-tag">${tr.lead.status !== "active" ? "Interim" : "Lead"}</span><button type="button" class="tp-card-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(tr.lead.roleId)}', '${escAttrJs(tr.lead.title)}', '${escAttrJs(tr.lead.name)}', '${escAttrJs(tr.lead.reportingManager)}')">Details →</button></div>
                    <div class="tp-card-name">${esc(tr.lead.name)} ${tr.lead.status !== "active" ? `<span class="tp-badge-interim">Interim</span>` : ""}</div>
                    <div class="tp-card-role-label">${esc(tr.lead.title)}</div>
                    <div class="tp-card-sub" style="font-size:11px;color:#64748B;margin-top:2px;">Reports to: ${esc(tr.lead.reportingManager)}</div>
                  </div>
                ` : ""}
                ${tr.members.map(m => renderSubDeptMemberCard(m, tr.lead ? tr.lead.name : leadName)).join("")}
              </div>
            </div>
          `).join("") : `<div class="tp-empty-msg">No active IT Operations team members found.</div>`}
        </div>
      </div>
    `;
  }

  function renderProgInsightsTree() {
    const sub = discoverSubDeptData("prog-insights");
    const prashantLead = sub.lead;
    const leadName = prashantLead ? prashantLead.name : "Vacant (Interim)";
    const analysts = sub.members || [];

    return `
      <div class="tp-subdept-container">
        <div class="tp-org-breadcrumb-bar">
          <button type="button" class="tp-btn-back-org" onclick="window.TeamPerformance.switchOrgView('org')">
            ← Entire Organization
          </button>
          <span class="tp-org-breadcrumb-sep">/</span>
          <span class="tp-org-breadcrumb-current">Program Insights — ${esc(leadName)}</span>
        </div>

        ${renderSubDeptLeadCard(prashantLead, "#10B981", "rgba(16,185,129,0.15)", "background:#ECFDF5;color:#047857;border-color:#A7F3D0;", "Insights Lead", "Vishvajit G Pawar")}

        <div class="tp-subdept-group" style="width:100%;max-width:960px;">
          <div class="tp-subdept-group-title">Data Analysts &amp; Research Associates (${analysts.length})</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(240px, 1fr));gap:14px;">
            ${analysts.length ? analysts.map(an => renderSubDeptMemberCard(an, leadName)).join("") : `<div class="tp-empty-msg">No active analysts found.</div>`}
          </div>
        </div>
      </div>
    `;
  }

  function renderProdEnableTree() {
    const sub = discoverSubDeptData("prod-enable");
    const bharat = sub.lead;
    const leadName = bharat ? bharat.name : "Vacant (Interim)";
    const members = sub.members || [];
    const inactiveEntries = sub.inactiveWithReportees || [];

    return `
      <div class="tp-subdept-container">
        <div class="tp-org-breadcrumb-bar">
          <button type="button" class="tp-btn-back-org" onclick="window.TeamPerformance.switchOrgView('org')">
            ← Entire Organization
          </button>
          <span class="tp-org-breadcrumb-sep">/</span>
          <span class="tp-org-breadcrumb-current">Product Enablement — ${esc(leadName)}</span>
        </div>

        ${renderSubDeptLeadCard(bharat, "#F59E0B", "rgba(245,158,11,0.15)", "background:#FFFBEB;color:#B45309;border-color:#FDE68A;", "Department Lead", "Vishvajit G Pawar")}

        <div class="tp-subdept-grid" style="justify-content:center;">
          ${inactiveEntries.map(entry => {
            const im = entry.inactiveEmp;
            const vacId = `vacant-${slugify(im.id || getEmpEmail(im))}`;
            return `
            <div class="tp-subdept-group" style="max-width:480px;width:100%;">
              <div class="tp-subdept-group-title">
                <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#F59E0B;"></span>
                Team Lead: Vacant (Interim)
              </div>
              <div class="tp-org-subnodes-wrap">
                <div class="tp-card tp-card-org tp-card-interim" onclick="window.TeamPerformance.openModal('${escAttrJs(vacId)}', '${escAttrJs(getEmpDesig(im) || "Team Lead")}', 'Vacant (Interim)', '${escAttrJs(leadName)}')">
                  <div class="tp-card-header"><span class="tp-org-pill-tag">Interim</span><button type="button" class="tp-card-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(vacId)}', '${escAttrJs(getEmpDesig(im) || "Team Lead")}', 'Vacant (Interim)', '${escAttrJs(leadName)}')">Details →</button></div>
                  <div class="tp-card-name">Vacant (Interim) <span class="tp-badge-interim">Interim</span></div>
                  <div class="tp-card-role-label">${esc(getEmpDesig(im) || "Team Lead")}</div>
                </div>
                ${entry.reportees.map(m => renderSubDeptMemberCard(m, "Vacant (Interim)")).join("")}
              </div>
            </div>`;
          }).join("")}
          ${(() => {
            const placedIds = new Set(inactiveEntries.flatMap(e => e.reportees.map(r => r.id)));
            const directMembers = members.filter(m => !placedIds.has(m.id));
            if (!directMembers.length && !inactiveEntries.length) {
              return `<div class="tp-empty-msg">No additional active Product Enablement team members.</div>`;
            }
            if (!directMembers.length) return "";
            return `
            <div class="tp-subdept-group" style="max-width:480px;width:100%;">
              <div class="tp-subdept-group-title">
                <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#F59E0B;"></span>
                Product Enablement Team (${directMembers.length})
              </div>
              <div class="tp-org-subnodes-wrap">
                ${directMembers.map(m => renderSubDeptMemberCard(m, leadName)).join("")}
              </div>
            </div>`;
          })()}
        </div>
      </div>
    `;
  }

  function renderCurationsTree() {
    const sub = discoverSubDeptData("curations");
    const vaidehiLead = sub.lead;
    const vaidehiName = vaidehiLead ? vaidehiLead.name : "Vacant (Interim)";
    const members = sub.members || [];

    const contentTeam = [];
    const curationTeam = [];
    members.forEach(m => {
      const dept = (m.dept || "").toLowerCase();
      const title = (m.title || "").toLowerCase();
      if (dept.includes("content") || (title.includes("content") && !title.includes("curation"))) {
        contentTeam.push(m);
      } else {
        curationTeam.push(m);
      }
    });

    const sortByMgrThenName = (a, b) => {
      const mgrCmp = (a.reportingManager || "").localeCompare(b.reportingManager || "");
      return mgrCmp !== 0 ? mgrCmp : a.name.localeCompare(b.name);
    };
    contentTeam.sort(sortByMgrThenName);
    curationTeam.sort(sortByMgrThenName);

    return `
      <div class="tp-subdept-container" style="display:flex;flex-direction:column;align-items:center;width:100%;">
        <div class="tp-org-breadcrumb-bar" style="width:100%;max-width:1100px;">
          <button type="button" class="tp-btn-back-org" onclick="window.TeamPerformance.switchOrgView('org')">
            ← Entire Organization
          </button>
          <span class="tp-org-breadcrumb-sep">/</span>
          <span class="tp-org-breadcrumb-current">Content &amp; Curations — ${esc(vaidehiName)}</span>
        </div>

        ${renderSubDeptLeadCard(vaidehiLead, "#EC4899", "rgba(236,72,153,0.15)", "background:#FDF2F8;color:#BE185D;border-color:#FBCFE8;", "Department Lead", "Vishvajit G Pawar")}

        <div class="tp-curations-subdept-grid">
          <div class="tp-subdept-group" style="width:100%;box-sizing:border-box;">
            <div class="tp-subdept-group-title" style="justify-content:flex-start;">
              <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#F59E0B;"></span>
              Content Team &middot; ${contentTeam.length} Members
            </div>
            <div class="tp-curations-associates-grid">
              ${contentTeam.length ? contentTeam.map(m => renderSubDeptMemberCard(m, vaidehiName)).join("") : `<div class="tp-empty-msg">No active content members.</div>`}
            </div>
          </div>

          <div class="tp-subdept-group" style="width:100%;box-sizing:border-box;">
            <div class="tp-subdept-group-title" style="justify-content:flex-start;">
              <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#EC4899;"></span>
              Curation Team &middot; ${curationTeam.length} Associates
            </div>
            <div class="tp-curations-associates-grid">
              ${curationTeam.length ? curationTeam.map(m => renderSubDeptMemberCard(m, vaidehiName)).join("") : `<div class="tp-empty-msg">No active curation associates.</div>`}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderPartnershipsTree() {
    const sub = discoverSubDeptData("partnerships");
    const sowmya = sub.lead;
    const leadName = sowmya ? sowmya.name : "Vacant (Interim)";
    const members = sub.members || [];

    return `
      <div class="tp-subdept-container">
        <div class="tp-org-breadcrumb-bar">
          <button type="button" class="tp-btn-back-org" onclick="window.TeamPerformance.switchOrgView('org')">
            ← Entire Organization
          </button>
          <span class="tp-org-breadcrumb-sep">/</span>
          <span class="tp-org-breadcrumb-current">Partnerships &amp; Founder's Office — ${esc(leadName)}</span>
        </div>

        ${renderSubDeptLeadCard(sowmya, "#3B82F6", "rgba(59,130,246,0.15)", "background:#EFF6FF;color:#1D4ED8;border-color:#BFDBFE;", "Partnerships Lead", "Sanjay Dalmia")}

        <div class="tp-subdept-group" style="width:100%;max-width:960px;">
          <div class="tp-subdept-group-title">Team Members &amp; Founder's Office Associates (${members.length})</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(240px, 1fr));gap:14px;">
            ${members.length ? members.map(m => renderSubDeptMemberCard(m, leadName)).join("") : `<div class="tp-empty-msg">No active team members found.</div>`}
          </div>
        </div>
      </div>
    `;
  }

  function renderCommunityMarketingTree() {
    const sub = discoverSubDeptData("community-marketing");
    const vaibhavi = sub.lead;
    const leadName = vaibhavi ? vaibhavi.name : "Vacant (Interim)";
    const members = sub.members || [];

    return `
      <div class="tp-subdept-container">
        <div class="tp-org-breadcrumb-bar">
          <button type="button" class="tp-btn-back-org" onclick="window.TeamPerformance.switchOrgView('org')">
            ← Entire Organization
          </button>
          <span class="tp-org-breadcrumb-sep">/</span>
          <span class="tp-org-breadcrumb-current">Community Marketing &amp; Communications — ${esc(leadName)}</span>
        </div>

        ${renderSubDeptLeadCard(vaibhavi, "#EC4899", "rgba(236,72,153,0.15)", "background:#FDF2F8;color:#BE185D;border-color:#FBCFE8;", "Marketing Lead", "Reena Dalmia")}

        <div class="tp-subdept-group" style="width:100%;max-width:960px;">
          <div class="tp-subdept-group-title">Communications &amp; Research Associates (${members.length})</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(240px, 1fr));gap:14px;">
            ${members.length ? members.map(m => renderSubDeptMemberCard(m, leadName)).join("") : `<div class="tp-empty-msg">No active associates found.</div>`}
          </div>
        </div>
      </div>
    `;
  }

  function drawOrgConnectors() {
    const svg = document.getElementById("tpSvg");
    const container = document.getElementById("tpCanvas");
    const treeContainer = document.getElementById("tpTreeContainer");
    if (!svg || !container || !treeContainer) return;

    const width = Math.max(container.scrollWidth, treeContainer.scrollWidth);
    const height = Math.max(container.scrollHeight, treeContainer.scrollHeight);
    svg.setAttribute("width", width);
    svg.setAttribute("height", height);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.style.width = width + "px";
    svg.style.height = height + "px";

    const ceoCard = document.getElementById("n-ceo");
    const stratCard = document.getElementById("n-strategy");
    const pillarHeadIds = ["n-fundraising", "n-cos", "n-coo", "n-platform", "n-community"];
    const headCards = pillarHeadIds.map(id => document.getElementById(id)).filter(Boolean);

    if (!ceoCard || !headCards.length) {
      svg.innerHTML = "";
      return;
    }

    let toSvg;
    const ctm = typeof svg.getScreenCTM === "function" ? svg.getScreenCTM() : null;
    if (ctm && typeof svg.createSVGPoint === "function") {
      const invCtm = ctm.inverse();
      const pt = svg.createSVGPoint();
      toSvg = (sx, sy) => {
        pt.x = sx;
        pt.y = sy;
        const res = pt.matrixTransform(invCtm);
        return { x: Math.round(res.x), y: Math.round(res.y) };
      };
    } else {
      const cRect = container.getBoundingClientRect();
      toSvg = (sx, sy) => ({
        x: Math.round(sx - cRect.left),
        y: Math.round(sy - cRect.top)
      });
    }

    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    const lineColor = isDark ? "#334155" : "#CBD5E1";
    let svgHtml = "";

    // 1. Line Strategy to CEO
    if (stratCard) {
      const sBox = stratCard.getBoundingClientRect();
      const cBox = ceoCard.getBoundingClientRect();
      const sPt = toSvg(sBox.right, sBox.top + sBox.height / 2);
      const cPt = toSvg(cBox.left, cBox.top + cBox.height / 2);
      svgHtml += `<line x1="${sPt.x}" y1="${sPt.y}" x2="${cPt.x}" y2="${cPt.y}" stroke="${lineColor}" stroke-width="2" stroke-dasharray="4 4" />`;
    }

    // 2. Vertical line from CEO bottom to rail
    const ceoBox = ceoCard.getBoundingClientRect();
    const ceoPt = toSvg(ceoBox.left + ceoBox.width / 2, ceoBox.bottom);
    const busY = ceoPt.y + 24;
    svgHtml += `<line x1="${ceoPt.x}" y1="${ceoPt.y}" x2="${ceoPt.x}" y2="${busY}" stroke="${lineColor}" stroke-width="2" />`;

    // 3. Horizontal rail across pillar heads
    const headPts = headCards.map(h => {
      const hBox = h.getBoundingClientRect();
      return toSvg(hBox.left + hBox.width / 2, hBox.top);
    });

    const minX = Math.min(...headPts.map(p => p.x));
    const maxX = Math.max(...headPts.map(p => p.x));

    svgHtml += `<line x1="${minX}" y1="${busY}" x2="${maxX}" y2="${busY}" stroke="${lineColor}" stroke-width="2" />`;

    // 4. Vertical drops down to each pillar head
    for (const hp of headPts) {
      svgHtml += `<line x1="${hp.x}" y1="${busY}" x2="${hp.x}" y2="${hp.y}" stroke="${lineColor}" stroke-width="2" />`;
    }

    svg.innerHTML = svgHtml;
  }

  function renderTree() {
    const container = document.getElementById("tpTreeContainer");
    if (!container) return;

    const tree = window.TEAM_PERFORMANCE_TREE || dynamicTree;
    if (!tree) {
      container.innerHTML = `<div class="tp-empty-msg">Hierarchy data loading...</div>`;
      return;
    }

    let html = "";
    if (activeOrgView === "org") {
      html = renderOrgRootView();
    } else if (activeOrgView === "itops") {
      html = renderItOpsTree();
    } else if (activeOrgView === "prog-insights") {
      html = renderProgInsightsTree();
    } else if (activeOrgView === "prod-enable") {
      html = renderProdEnableTree();
    } else if (activeOrgView === "curations") {
      html = renderCurationsTree();
    } else if (activeOrgView === "partnerships") {
      html = renderPartnershipsTree();
    } else if (activeOrgView === "community-marketing") {
      html = renderCommunityMarketingTree();
    } else {
      // Program Implementation Field Hierarchy with Breadcrumb
      const stateLabels = { MH: "Maharashtra", CH: "Chhattisgarh", MP: "Madhya Pradesh", BR: "Bihar" };
      const currentLabel = stateLabels[activeState] || activeState;
      const breadcrumb = `
        <div class="tp-org-breadcrumb-bar">
          <button type="button" class="tp-btn-back-org" onclick="window.TeamPerformance.switchOrgView('org')">
            ← Entire Organization
          </button>
          <span class="tp-org-breadcrumb-sep">/</span>
          <span class="tp-org-breadcrumb-current">Program Implementation (${esc(currentLabel)})</span>
        </div>
      `;

      if (activeState === "MH") {
        html = breadcrumb + renderMaharashtraTree(tree);
      } else if (activeState === "CH") {
        html = breadcrumb + renderChhattisgarhTree(tree);
      } else if (activeState === "MP") {
        html = breadcrumb + renderMadhyaPradeshTree(tree);
      } else if (activeState === "BR") {
        html = breadcrumb + renderBiharTree(tree);
      }
    }

    container.innerHTML = html;
    applySearchHighlights();
    updateCounts();
    const newRootCard = document.querySelector(".tp-card-root");
    if (newRootCard && window.__tpResizeObserver) {
      try { window.__tpResizeObserver.observe(newRootCard); } catch (_) {}
    }
    scheduleConnectorUpdate();
  }

  function renderStateTreeLayout(sl, divisions, stateLabel, stateCode) {
    if (!sl) return `<div class="tp-empty-msg">${esc(stateLabel)} data not available.</div>`;

    const distTotal = sl.districtsCount != null ? sl.districtsCount : (divisions || []).reduce((a, c) => a + c.pmColumns.reduce((pa, p) => pa + p.districts.length, 0), 0);
    const poTotal = sl.posCount != null ? sl.posCount : (divisions || []).reduce((a, c) => a + c.pmColumns.reduce((pa, p) => pa + p.districts.reduce((da, d) => da + d.pos.length, 0), 0), 0);
    const pmsTotal = sl.pmsCount != null ? sl.pmsCount : (divisions || []).reduce((a, c) => a + c.pmColumns.length, 0);
    const divsTotal = sl.divisionsCount != null ? sl.divisionsCount : (divisions || []).length;

    let html = "";

    // Level 0: State Lead Node
    html += `
      <div class="tp-row tp-row-root" id="tpRowRoot">
        <div class="tp-card tp-card-root" id="node-${sl.roleId}" style="cursor:pointer;" onclick="window.TeamPerformance.openModal('${escAttrJs(sl.roleId)}', '${escAttrJs(sl.designation || sl.title || "State Lead")}', '${escAttrJs(sl.name || "Vishvajit G Pawar")}', '${escAttrJs(sl.reportingManager || "Prashant Patil")}')">
          <div class="tp-card-header">
            <span class="tp-tag tp-tag-gold">${esc(stateLabel)}</span>
            <button type="button" class="tp-card-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(sl.roleId)}', '${escAttrJs(sl.designation || sl.title || "State Lead")}', '${escAttrJs(sl.name || "Vishvajit G Pawar")}', '${escAttrJs(sl.reportingManager || "Prashant Patil")}')">Details &rarr;</button>
          </div>
          <div class="tp-card-name">${esc(sl.name || "Vishvajit G Pawar")}</div>
          <div class="tp-card-role-label">${esc(sl.designation || sl.title || "State Lead")}</div>
          <div class="tp-card-sub">${esc(sl.title || stateLabel)} &middot; ${sl.subtitle ? esc(sl.subtitle) : "State Operations &amp; Strategy"}</div>
          <div class="tp-card-stats">
            <div class="tp-stat-item"><strong>${divsTotal}</strong><span>${divsTotal === 1 ? "Division" : "Divisions"}</span></div>
            <div class="tp-stat-item"><strong>${pmsTotal}</strong><span>${pmsTotal === 1 ? "Prog Mgr" : "Prog Mgrs"}</span></div>
            <div class="tp-stat-item"><strong>${distTotal}</strong><span>${distTotal === 1 ? "District" : "Districts"}</span></div>
            <div class="tp-stat-item"><strong>${poTotal}</strong><span>POs</span></div>
          </div>
        </div>
      </div>
    `;

    // Level 1: Row of Division Cards
    html += `<div class="tp-divisions-row" id="tpDivisionsRow">`;
    (divisions || []).forEach(div => {
      const isExpanded = expandedDivisions.has(div.divisionId);
      const isMatched = searchQuery && (matchesQuery(div.divisionTitle, div.divisionLead, div.divisionRole, div.reportingManager) || div.pmColumns.some(pm => matchesQuery(pm.name, pm.label, pm.reportingManager)));
      const distCount = div.pmColumns.reduce((a, c) => a + (c.districts?.length || 0), 0);
      const poCount = div.pmColumns.reduce((a, c) => a + c.districts.reduce((da, d) => da + (d.pos?.length || 0), 0), 0);

      html += `
        <div class="tp-card tp-card-div ${isExpanded ? "tp-expanded-card" : ""} ${isMatched ? "tp-matched" : ""}" id="node-${div.divisionId}">
          <div class="tp-card-header">
            <span class="tp-tag tp-tag-teal">Division</span>
          </div>
          <div class="tp-card-name">${esc(div.divisionTitle)}</div>
          <div class="tp-card-meta">
            <span>${div.pmColumns.length} ${div.pmColumns.length === 1 ? "PM" : "PMs"}</span> &middot; 
            <span>${distCount} ${distCount === 1 ? "District" : "Districts"}</span> &middot; 
            <span>${poCount} POs</span>
          </div>
          <div class="tp-card-footer-actions">
            <button type="button" class="tp-toggle-team-btn ${isExpanded ? "active" : ""}" onclick="window.TeamPerformance.toggleDivision('${escAttrJs(div.divisionId)}')">
              ${isExpanded ? "▲ Hide Team" : "▼ View Team (" + div.pmColumns.length + " " + (div.pmColumns.length === 1 ? "PM" : "PMs") + ")"}
            </button>
          </div>
        </div>
      `;
    });
    html += `</div>`;

    // Level 2: Expanded Division Team Sections (Rendered beneath the division row)
    const expandedList = (divisions || []).filter(d => expandedDivisions.has(d.divisionId));
    if (expandedList.length > 0) {
      html += `<div class="tp-expanded-divisions-container">`;
      expandedList.forEach(div => {
        const isInterim = !div.divisionLead || /interim|vacant/i.test(div.divisionLead);
        const divDistCount = div.pmColumns.reduce((a, c) => a + (c.districts?.length || 0), 0);
        const divPoCount = div.pmColumns.reduce((a, c) => a + c.districts.reduce((da, d) => da + (d.pos?.length || 0), 0), 0);
        const divPmCount = div.pmColumns.length;

        html += `
          <div class="tp-division-expanded-panel" id="divpanel-${div.divisionId}">
            <div class="tp-panel-banner">
              <div class="tp-panel-banner-left">
                <span class="tp-panel-badge">Active Division</span>
                <h4 class="tp-panel-title">${esc(div.divisionTitle)} &mdash; Team Flowchart</h4>
              </div>
              <div class="tp-panel-banner-right">
                <button type="button" class="tp-btn tp-btn-sm tp-btn-cancel" onclick="window.TeamPerformance.toggleDivision('${escAttrJs(div.divisionId)}')">&times; Close</button>
              </div>
            </div>

            <!-- Tier 1: Division Manager (DM) Tree Node -->
            <div class="tp-tree-tier tp-tree-tier-dm">
              <div class="tp-card tp-card-dm ${isInterim ? 'tp-card-interim' : ''}" id="node-dm-${div.divisionId}" style="cursor:pointer;" onclick="window.TeamPerformance.openModal('${escAttrJs(div.divisionRoleId)}', '${escAttrJs(div.divisionRole || "Division Manager")}', '${escAttrJs(div.divisionLead || "Interim Lead")}', '${escAttrJs(div.reportingManager || sl.name || "Vishvajit G Pawar")}')">
                <div class="tp-card-header">
                  <span class="tp-tag ${isInterim ? 'tp-tag-gray' : 'tp-tag-purple'}">${isInterim ? 'Interim DM' : esc(div.divisionRole || 'Division Manager')}</span>
                  <button type="button" class="tp-card-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(div.divisionRoleId)}', '${escAttrJs(div.divisionRole || "Division Manager")}', '${escAttrJs(div.divisionLead || "Interim Lead")}', '${escAttrJs(div.reportingManager || sl.name || "Vishvajit G Pawar")}')">Details &rarr;</button>
                </div>
                <div class="tp-card-name">${esc(div.divisionLead || "Interim Lead")}</div>
                <div class="tp-card-role-label">${esc(div.divisionRole || "Division Manager")}</div>
                <div class="tp-card-sub">${esc(div.divisionTitle)} &middot; Division Operations</div>
                <div class="tp-badge-sm-tag">${divPmCount} ${divPmCount === 1 ? 'Program Manager' : 'Program Managers'} &middot; ${divDistCount} ${divDistCount === 1 ? 'District' : 'Districts'} &middot; ${divPoCount} POs</div>
              </div>
            </div>

            <!-- Vertical Tree Connector Stem -->
            <div class="tp-tree-connector-v"></div>

            <!-- Tier 2: Program Manager (PM) Columns Row -->
            <div class="tp-tree-tier-pms">
              <div class="tp-pm-row">
                ${div.pmColumns.map(pm => renderPMColumn(pm, div)).join("")}
              </div>
            </div>
          </div>
        `;
      });
      html += `</div>`;
    }

    return html;
  }

  function renderMaharashtraTree(tree) {
    const sl = tree.stateLead || {
      roleId: "statelead",
      name: "Vishvajit G Pawar",
      designation: "State Lead",
      reportingManager: "Prashant Patil",
      title: "State Lead — Maharashtra",
      subtitle: "State Operations & Strategy",
      divisionsCount: 5,
      pmsCount: 16,
      districtsCount: 42,
      posCount: 57,
      activeStaffCount: 74
    };
    return renderStateTreeLayout(sl, tree.mhDivisions || [], "State Lead · Maharashtra", "MH");
  }

  function renderChhattisgarhTree(tree) {
    const sl = tree.chRoot || {
      roleId: "dm-cg",
      name: "Jeetendra Singh",
      designation: "Division Manager",
      reportingManager: "Vishvajit G Pawar",
      title: "State Lead — Chhattisgarh",
      divisionsCount: 5,
      pmsCount: 10,
      districtsCount: 16,
      posCount: 24,
      activeStaffCount: 29
    };
    return renderStateTreeLayout(sl, tree.chDivisions || [], "State Lead · Chhattisgarh", "CH");
  }

  function renderMadhyaPradeshTree(tree) {
    const sl = tree.mpRoot || {
      roleId: "pm-v2",
      name: "Abhijeet L Vaidhay",
      designation: "Program Manager / Interim",
      reportingManager: "Vishvajit G Pawar",
      title: "State Operations — Madhya Pradesh",
      divisionsCount: 1,
      pmsCount: 1,
      districtsCount: 2,
      posCount: 4,
      activeStaffCount: 5
    };
    return renderStateTreeLayout(sl, tree.mpDivisions || [], "State Operations · Madhya Pradesh", "MP");
  }

  function renderBiharTree(tree) {
    const sl = tree.brRoot || {
      roleId: "dm-pune",
      name: "Manoj C Girase",
      designation: "Associate Division Manager / Interim",
      reportingManager: "Vishvajit G Pawar",
      title: "State Operations — Bihar",
      divisionsCount: 1,
      pmsCount: 1,
      districtsCount: 1,
      posCount: 4,
      activeStaffCount: 4
    };
    return renderStateTreeLayout(sl, tree.brDivisions || [], "State Operations · Bihar", "BR");
  }

  function renderPMColumn(pm, div) {
    const isMatched = searchQuery && matchesQuery(pm.name, pm.label, pm.pmId, pm.designation, pm.reportingManager);
    const pmMgr = pm.reportingManager || (div ? (div.divisionLead || "Division Manager") : "Division Manager");
    return `
      <div class="tp-pm-col ${isMatched ? "tp-matched" : ""}">
        <div class="tp-card tp-card-pm ${pm.isVacant ? "tp-card-interim" : ""}" id="node-${pm.pmId}" style="cursor:pointer;" onclick="window.TeamPerformance.openModal('${escAttrJs(pm.roleId || pm.pmId)}', '${escAttrJs((pm.label || "Program Manager").replace(/\s+Track$/i, ""))}', '${escAttrJs(pm.name)}', '${escAttrJs(pmMgr)}')">
          <div class="tp-card-header">
            <span class="tp-tag tp-tag-blue">${esc((pm.label || "Program Manager").replace(/\s+Track$/i, ""))}</span>
            <button type="button" class="tp-card-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(pm.roleId || pm.pmId)}', '${escAttrJs((pm.label || "Program Manager").replace(/\s+Track$/i, ""))}', '${escAttrJs(pm.name)}', '${escAttrJs(pmMgr)}')">Details &rarr;</button>
          </div>
          <div class="tp-card-name">${esc(pm.name)}</div>
          <div class="tp-card-role-label">${esc(pm.designation || pm.label || "Program Manager")}</div>
          <div class="tp-card-sub">${pm.districts.length} ${pm.districts.length === 1 ? "District" : "Districts"} Assigned</div>
          ${pm.badge ? `<div class="tp-badge-sm-tag">${esc(pm.badge)}</div>` : ""}
        </div>

        <div class="tp-districts-list">
          ${pm.districts.map(dst => renderDistrictCard(dst, pm.name)).join("")}
        </div>
      </div>
    `;
  }

  function renderDistrictCard(dst, pmName) {
    const isMatched = searchQuery && (matchesQuery(dst.name, dst.roleId, dst.reportingManager) || dst.pos.some(p => matchesQuery(p.cleanName || p.name, p.roleId, p.designation, p.reportingManager)));
    const dstMgr = dst.reportingManager || pmName || "Program Manager";
    return `
      <div class="tp-district-card ${isMatched ? "tp-matched" : ""}" id="node-${dst.cardId}" style="cursor:pointer;" onclick="window.TeamPerformance.openModal('${escAttrJs(dst.roleId)}', 'District Operations', '${escAttrJs(dst.name)}', '${escAttrJs(dstMgr)}')">
        <div class="tp-district-header">
          <div class="tp-dist-pip"></div>
          <div class="tp-dist-title-box">
            <span class="tp-dist-title">${esc(dst.name)}</span>
          </div>
          <button type="button" class="tp-row-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(dst.roleId)}', 'District Operations', '${escAttrJs(dst.name)}', '${escAttrJs(dstMgr)}')">Details &rarr;</button>
        </div>
        <div class="tp-pos-list">
          ${dst.pos.map(po => {
            const poMgr = po.reportingManager || dstMgr;
            const poName = po.cleanName || po.name;
            return `
            <div class="tp-po-row ${searchQuery && matchesQuery(poName, po.roleId, po.designation, poMgr) ? "tp-matched-row" : ""}" style="cursor:pointer;" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(po.roleId)}', '${escAttrJs(po.designation || "Project Officer")}', '${escAttrJs(poName)}', '${escAttrJs(poMgr)}')">
              <div class="tp-po-info">
                <span class="tp-po-dot"></span>
                <div class="tp-po-text-wrap">
                  <div class="tp-po-name">${esc(poName)}</div>
                  <div class="tp-po-role">${esc(po.designation || "Project Officer")}</div>
                </div>
              </div>
              <button type="button" class="tp-row-details-btn" onclick="event.stopPropagation();window.TeamPerformance.openModal('${escAttrJs(po.roleId)}', '${escAttrJs(po.designation || "Project Officer")}', '${escAttrJs(poName)}', '${escAttrJs(poMgr)}')">Details &rarr;</button>
            </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  function matchesQuery(...terms) {
    if (!searchQuery) return false;
    const q = searchQuery.toLowerCase();
    return terms.some(t => t && String(t).toLowerCase().includes(q));
  }

  function updateCounts() {
    const badge = document.getElementById("tpTotalCountBadge");
    if (!badge) return;

    if (activeOrgView !== "program-impl") {
      updateHeaderForOrgView();
      return;
    }

    const tree = window.TEAM_PERFORMANCE_TREE || dynamicTree;
    if (!tree) return;

    if (activeState === "MH") {
      const sl = tree.stateLead;
      const activeDivName = (tree.mhDivisions || []).find(d => expandedDivisions.has(d.divisionId))?.divisionTitle;
      const expStatus = activeDivName ? `${activeDivName} Active` : "All Collapsed";
      badge.textContent = `Maharashtra · 5 Divisions (${expStatus}) · ${sl ? sl.pmsCount : 16} PMs · ${sl ? sl.districtsCount : 42} Districts · ${sl ? sl.posCount : 57} POs (${sl ? sl.activeStaffCount : 74} Staff)`;
    } else if (activeState === "CH") {
      const sl = tree.chRoot;
      const activeDivName = (tree.chDivisions || []).find(d => expandedDivisions.has(d.divisionId))?.divisionTitle;
      const expStatus = activeDivName ? `${activeDivName} Active` : "All Collapsed";
      badge.textContent = `Chhattisgarh · ${sl ? sl.divisionsCount : 5} Divisions (${expStatus}) · ${sl ? sl.pmsCount : 10} PMs · ${sl ? sl.districtsCount : 16} Districts · ${sl ? sl.posCount : 24} POs (${sl ? sl.activeStaffCount : 29} Staff)`;
    } else if (activeState === "MP") {
      const sl = tree.mpRoot;
      const activeDivName = (tree.mpDivisions || []).find(d => expandedDivisions.has(d.divisionId))?.divisionTitle;
      const expStatus = activeDivName ? `${activeDivName} Active` : "All Collapsed";
      badge.textContent = `Madhya Pradesh · ${sl ? sl.divisionsCount : 1} Division (${expStatus}) · ${sl ? sl.pmsCount : 1} PM · ${sl ? sl.districtsCount : 2} Districts · ${sl ? sl.posCount : 4} POs (${sl ? sl.activeStaffCount : 5} Staff)`;
    } else if (activeState === "BR") {
      const sl = tree.brRoot;
      const activeDivName = (tree.brDivisions || []).find(d => expandedDivisions.has(d.divisionId))?.divisionTitle;
      const expStatus = activeDivName ? `${activeDivName} Active` : "All Collapsed";
      badge.textContent = `Bihar · ${sl ? sl.divisionsCount : 1} Division (${expStatus}) · ${sl ? sl.pmsCount : 1} PM · ${sl ? sl.districtsCount : 1} District · ${sl ? sl.posCount : 4} POs (${sl ? sl.activeStaffCount : 4} Staff)`;
    }
  }

  function toggleDivision(divId) {
    const willOpen = !expandedDivisions.has(divId);
    if (expandedDivisions.has(divId)) {
      expandedDivisions.delete(divId);
    } else {
      expandedDivisions.clear();
      expandedDivisions.add(divId);
    }
    renderDivisionPills();
    renderTree();
    if (willOpen) {
      setTimeout(() => {
        const panel = document.getElementById("divpanel-" + divId);
        if (panel) {
          panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }, 60);
    }
  }

  function expandAll() {
    const tree = window.TEAM_PERFORMANCE_TREE || dynamicTree || {};
    if (activeState === "MH") {
      (tree.mhDivisions || []).forEach(d => expandedDivisions.add(d.divisionId));
    } else if (activeState === "CH") {
      (tree.chDivisions || []).forEach(d => expandedDivisions.add(d.divisionId));
    } else if (activeState === "MP") {
      (tree.mpDivisions || []).forEach(d => expandedDivisions.add(d.divisionId));
    } else if (activeState === "BR") {
      (tree.brDivisions || []).forEach(d => expandedDivisions.add(d.divisionId));
    }
    renderDivisionPills();
    renderTree();
  }

  function collapseAll() {
    expandedDivisions.clear();
    renderDivisionPills();
    renderTree();
  }

  // --- SVG Connectors ---
  let connectorRaf = null;
  function scheduleConnectorUpdate() {
    if (connectorRaf) cancelAnimationFrame(connectorRaf);
    connectorRaf = requestAnimationFrame(() => {
      drawConnectors();
    });
    setTimeout(drawConnectors, 40);
    setTimeout(drawConnectors, 150);
    setTimeout(drawConnectors, 350);
    setTimeout(drawConnectors, 800);
  }

  function drawConnectors() {
    const svg = document.getElementById("tpSvg");
    const container = document.getElementById("tpCanvas");
    const treeContainer = document.getElementById("tpTreeContainer");
    if (!svg || !container || !treeContainer) return;

    // Sizing SVG precisely to canvas scroll bounds
    const width = Math.max(container.scrollWidth, treeContainer.scrollWidth);
    const height = Math.max(container.scrollHeight, treeContainer.scrollHeight);
    svg.setAttribute("width", width);
    svg.setAttribute("height", height);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.style.width = width + "px";
    svg.style.height = height + "px";

    if (activeOrgView === "org") {
      drawOrgConnectors();
      return;
    } else if (activeOrgView !== "program-impl") {
      svg.innerHTML = "";
      return;
    }

    const rootCard = document.querySelector(".tp-card-root");
    const divCards = document.querySelectorAll(".tp-divisions-row .tp-card-div");

    if (!rootCard || !divCards.length) {
      svg.innerHTML = "";
      return;
    }

    // Convert screen coordinates to SVG viewBox coordinates (100% immune to html CSS zoom, DPR, scaling)
    let toSvg;
    const ctm = typeof svg.getScreenCTM === "function" ? svg.getScreenCTM() : null;
    if (ctm && typeof svg.createSVGPoint === "function") {
      const invCtm = ctm.inverse();
      const pt = svg.createSVGPoint();
      toSvg = (sx, sy) => {
        pt.x = sx;
        pt.y = sy;
        const res = pt.matrixTransform(invCtm);
        return { x: Math.round(res.x), y: Math.round(res.y) };
      };
    } else {
      const cRect = container.getBoundingClientRect();
      toSvg = (sx, sy) => ({
        x: Math.round(sx - cRect.left),
        y: Math.round(sy - cRect.top)
      });
    }

    const rBox = rootCard.getBoundingClientRect();
    const rPt = toSvg(rBox.left + rBox.width / 2, rBox.bottom);
    const rX = rPt.x;
    const rY = rPt.y;

    const divPoints = [];
    divCards.forEach(dCard => {
      const dBox = dCard.getBoundingClientRect();
      if (dBox.width > 0 && dBox.height > 0) {
        const dPt = toSvg(dBox.left + dBox.width / 2, dBox.top);
        divPoints.push({ dX: dPt.x, dY: dPt.y, id: dCard.id, el: dCard });
      }
    });

    if (!divPoints.length) {
      svg.innerHTML = "";
      return;
    }

    // Bus level: perfectly centered halfway between root bottom and nearest division top
    const minDivY = Math.min(...divPoints.map(p => p.dY));
    const busY = Math.round((rY + minDivY) / 2);
    const minX = Math.min(rX, ...divPoints.map(p => p.dX));
    const maxX = Math.max(rX, ...divPoints.map(p => p.dX));

    let paths = "";

    // 1. Root pip at bottom of State Lead card
    paths += `<circle cx="${rX}" cy="${rY}" r="4" class="tp-connector-root-pip"/>`;

    // 2. Base trunk stem from State Lead down to bus level
    paths += `<line x1="${rX}" y1="${rY}" x2="${rX}" y2="${busY}" class="tp-connector-trunk"/>`;

    // 3. Central junction hub
    paths += `<circle cx="${rX}" cy="${busY}" r="5" class="tp-connector-hub"/>`;

    // 4. Base horizontal bus bar (single clean continuous line across all divisions, ZERO overlap)
    paths += `<line x1="${minX}" y1="${busY}" x2="${maxX}" y2="${busY}" class="tp-connector-branch tp-connector-busbar"/>`;

    // 5. Individual vertical drops to each division card
    divPoints.forEach(pt => {
      paths += `
        <g class="tp-connector-group" id="conn-${pt.id}">
          <line x1="${pt.dX}" y1="${busY}" x2="${pt.dX}" y2="${pt.dY}" class="tp-connector-branch tp-connector-drop" id="drop-${pt.id}"/>
          <circle cx="${pt.dX}" cy="${pt.dY}" r="3.5" class="tp-connector-anchor" id="anchor-${pt.id}"/>
        </g>
      `;
    });

    // 6. Active overlay group (ALWAYS painted on top so highlighted paths never get covered)
    paths += `
      <g id="tpActiveOverlay" style="display: none;">
        <line x1="${rX}" y1="${rY}" x2="${rX}" y2="${busY}" class="tp-connector-trunk highlighted" id="tpActiveTrunk"/>
        <circle cx="${rX}" cy="${busY}" r="5" class="tp-connector-hub highlighted" id="tpActiveHub"/>
        <path d="" fill="none" class="tp-connector-branch highlighted" id="tpActiveBranch"/>
        <circle cx="0" cy="0" r="5" class="tp-connector-anchor highlighted" id="tpActiveAnchor"/>
      </g>
    `;

    svg.innerHTML = paths;

    function setActiveHighlight(pt) {
      const overlay = document.getElementById("tpActiveOverlay");
      const activeBranch = document.getElementById("tpActiveBranch");
      const activeAnchor = document.getElementById("tpActiveAnchor");
      if (!overlay || !activeBranch || !activeAnchor) return;

      let targetPt = pt;
      if (!targetPt) {
        targetPt = divPoints.find(p => p.el.classList.contains("tp-expanded-card"));
      }

      if (targetPt) {
        overlay.style.display = "";
        activeBranch.setAttribute("d", `M ${rX} ${busY} L ${targetPt.dX} ${busY} L ${targetPt.dX} ${targetPt.dY}`);
        activeAnchor.setAttribute("cx", targetPt.dX);
        activeAnchor.setAttribute("cy", targetPt.dY);
      } else {
        overlay.style.display = "none";
      }
    }

    // Initial active highlight based on currently expanded division
    setActiveHighlight(null);

    // Attach hover effects
    divPoints.forEach(pt => {
      pt.el.onmouseenter = () => setActiveHighlight(pt);
      pt.el.onmouseleave = () => setActiveHighlight(null);
    });

    rootCard.onmouseenter = () => {
      const overlay = document.getElementById("tpActiveOverlay");
      if (overlay) overlay.style.display = "none";
      const trunk = document.querySelector(".tp-connector-trunk");
      const hub = document.querySelector(".tp-connector-hub");
      if (trunk) trunk.classList.add("highlighted");
      if (hub) hub.classList.add("highlighted");
      document.querySelectorAll(".tp-connector-branch").forEach(b => b.classList.add("highlighted"));
      document.querySelectorAll(".tp-connector-anchor").forEach(a => a.classList.add("highlighted"));
    };
    rootCard.onmouseleave = () => {
      const trunk = document.querySelector(".tp-connector-trunk");
      const hub = document.querySelector(".tp-connector-hub");
      if (trunk) trunk.classList.remove("highlighted");
      if (hub) hub.classList.remove("highlighted");
      document.querySelectorAll(".tp-connector-branch").forEach(b => b.classList.remove("highlighted"));
      document.querySelectorAll(".tp-connector-anchor").forEach(a => a.classList.remove("highlighted"));
      setActiveHighlight(null);
    };
  }


  // --- Modal & Multi-Tab Editor Logic ---

  function resolveCardDetails(roleId, fallbackLevel, fallbackPerson, fallbackReportingMgr) {
    let resolvedId = String(roleId || "").trim();
    const cleanId = resolvedId.toLowerCase();
    const isVacantSlot = cleanId.startsWith("vacant-") || /^vacant\s*\(interim\)$/i.test(String(fallbackPerson || "").trim());

    const roleData = getRoleData(resolvedId) || {};

    // Look up active employee in liveEmployees (never expose inactive employee name on vacant slots)
    const stripped = resolvedId.replace(/-(?:ch|mh|mp|br)-[a-z0-9_-]+$/i, "");
    const cleanStripped = stripped.toLowerCase();
    let emp = null;
    if (!isVacantSlot) {
      emp = (liveEmployees || []).find(e =>
        isActiveEmployee(e) && (
          e.id === resolvedId ||
          e.id === stripped ||
          (e.Email && (e.Email.trim().toLowerCase() === cleanId || e.Email.trim().toLowerCase() === cleanStripped)) ||
          (fallbackPerson && e.Name && e.Name.trim().toLowerCase() === String(fallbackPerson).trim().toLowerCase())
        )
      );
      if (!emp && OFFICIAL_ORGCHART_ROLE_IDS.has(cleanId)) {
        emp = getLiveRoleHolder(resolvedId);
      }
    }

    // 1. Resolve Role
    let roleName = (fallbackLevel || roleData.title || roleData.level || (emp ? emp.Designation : null) || roleData.designation || "Role").replace(/\s+Track$/i, "").trim();
    if (cleanId === "statelead") {
      roleName = "State Lead";
    } else if (cleanId === "dm-pune") {
      roleName = "Associate Division Manager";
    } else if (cleanId.startsWith("dm-")) {
      roleName = roleName || "Division Manager";
    } else if (cleanId.startsWith("pm-")) {
      roleName = roleName || "Program Manager";
    } else if (cleanId.startsWith("d-")) {
      roleName = "District Operations";
    }

    // 2. Resolve Name
    let personName = "";
    if (isVacantSlot) {
      personName = "Vacant (Interim)";
    } else if (fallbackPerson && !/^(role|designation|staff member|district|division operations)$/i.test(fallbackPerson.trim())) {
      personName = fallbackPerson;
    } else if (emp && emp.Name) {
      personName = emp.Name;
    } else if (roleData.name && !/^(role|designation|staff member|district|division operations)$/i.test(roleData.name.trim())) {
      personName = roleData.name;
    } else if (roleData.person && !/^(role|designation|staff member|district|division operations|.*operations.*)$/i.test(roleData.person.trim())) {
      personName = roleData.person;
    } else if (cleanId.startsWith("d-") || fallbackLevel === "District") {
      personName = (fallbackPerson || roleData.title || "District") + " — District Operations";
    } else if (roleData.title && !/^(associate division manager|division manager|program manager|project officer|state lead)$/i.test(roleData.title.trim())) {
      personName = roleData.title;
    } else {
      personName = "Vacant (Interim)";
    }

    // Clean any prefix like "Program Manager: " or suffix like " · 8 districts"
    personName = personName.replace(/^(?:program manager|division manager|project officer|state lead|coo)\s*:\s*/i, "");
    personName = personName.replace(/\s*·\s*\d+\s*(?:districts?|zones?|staff|pos?).*$/i, "").trim();

    // 3. Resolve Reporting Manager: Prioritize live database reporting manager
    const liveMgr = emp ? resolveManagerName(emp, "") : "";
    let reportingMgr = (liveMgr && liveMgr !== "Leadership" && liveMgr !== "None")
      ? liveMgr
      : (fallbackReportingMgr || (roleData.reportingManager || null));

    if (!reportingMgr || reportingMgr === "Leadership" || reportingMgr === "None") {
      if (cleanId === "statelead") {
        reportingMgr = "Prashant Patil";
      } else if (cleanId.startsWith("dm-") || cleanId.includes("division")) {
        reportingMgr = "Vishvajit G Pawar";
      } else if (cleanId.startsWith("pm-")) {
        reportingMgr = "Division Manager";
      } else if (cleanId.startsWith("d-")) {
        reportingMgr = "Program Manager";
      } else {
        reportingMgr = roleData.reportingManager || "Operations Lead";
      }
    }
    // Clean any prefix like "Program Manager: " or "Reporting Manager: "
    reportingMgr = String(reportingMgr)
      .replace(/^(?:reporting manager|program manager|division manager|operations lead|coo|state lead)\s*:\s*/i, "")
      .replace(/\s*·\s*.*$/, "")
      .trim();

    return { resolvedId, personName, roleName, reportingMgr, roleData };
  }

  // --- Global Background Scroll Lock Manager for OLF Insight ---
  let savedContentScrollTop = 0;

  function lockBackgroundScroll() {
    const contentArea = document.querySelector('.content-area') || document.getElementById('pageContent');
    if (contentArea) {
      savedContentScrollTop = contentArea.scrollTop;
    }
    document.body.classList.add('tp-modal-open');
  }

  function unlockBackgroundScroll() {
    document.body.classList.remove('tp-modal-open');
    const contentArea = document.querySelector('.content-area') || document.getElementById('pageContent');
    if (contentArea && savedContentScrollTop > 0) {
      contentArea.scrollTop = savedContentScrollTop;
    }
  }

  function openModal(roleId, fallbackLevel, fallbackPerson, fallbackReportingMgr) {
    const details = resolveCardDetails(roleId, fallbackLevel, fallbackPerson, fallbackReportingMgr);
    const resolvedId = details.resolvedId;

    currentModalRoleId = resolvedId;
    activeModalTab = "goals";
    tabEditStates = { goals: false, role: false, priority: false, annexures: false };

    const modal = document.getElementById("tpModal");
    if (!modal) return;

    // 1. Name
    const titleEl = document.getElementById("tpModalTitle");
    if (titleEl) {
      titleEl.textContent = details.personName;
    }

    // 2. Role
    const levelEl = document.getElementById("tpModalLevel");
    if (levelEl) {
      levelEl.textContent = details.roleName;
    }

    // 3. Reporting Manager
    const personEl = document.getElementById("tpModalPerson");
    if (personEl) {
      if (details.reportingMgr && details.reportingMgr !== "None" && details.reportingMgr !== "—") {
        personEl.innerHTML = `<span class="tp-modal-mgr-label">Reporting Manager:</span> <span class="tp-modal-mgr-name" id="tpModalMgrName">${esc(details.reportingMgr)}</span>`;
        personEl.style.display = "flex";
      } else {
        personEl.style.display = "none";
      }
    }

    renderAllModalTabs(resolvedId);
    switchTab("goals");
    updateModalEditControlsVisibility(resolvedId);

    lockBackgroundScroll();
    modal.classList.add("open");
    const dialog = modal.querySelector(".tp-modal-dialog");
    if (dialog && !dialog.__wheelAttached) {
      dialog.__wheelAttached = true;
      dialog.addEventListener("wheel", function(e) {
        e.stopPropagation();
      }, { passive: true });
    }
  }

  function toggleModalMaximize() {
    isModalMaximized = !isModalMaximized;
    const dialog = document.querySelector("#tpModal .tp-modal-dialog");
    const modal = document.getElementById("tpModal");
    const btn = document.getElementById("tpModalMaxBtn");
    if (dialog) {
      dialog.classList.toggle("maximized", isModalMaximized);
    }
    if (modal) {
      modal.classList.toggle("maximized", isModalMaximized);
    }
    if (btn) {
      btn.innerHTML = isModalMaximized ? "[-]" : "[+]";
      btn.title = isModalMaximized ? "Restore default size" : "Maximize / Fullscreen";
      btn.setAttribute("aria-label", isModalMaximized ? "Restore default size" : "Maximize / Fullscreen");
    }
  }

  function closeModal() {
    const modal = document.getElementById("tpModal");
    if (modal) {
      modal.classList.remove("open");
      modal.classList.remove("maximized");
    }
    const dialog = document.querySelector("#tpModal .tp-modal-dialog");
    if (dialog) dialog.classList.remove("maximized");
    isModalMaximized = false;
    const btn = document.getElementById("tpModalMaxBtn");
    if (btn) {
      btn.innerHTML = "[+]";
      btn.title = "Maximize / Fullscreen";
      btn.setAttribute("aria-label", "Maximize / Fullscreen");
    }
    currentModalRoleId = null;
    tabEditStates = { goals: false, role: false, priority: false, annexures: false };
    unlockBackgroundScroll();
  }

  function switchTab(tabKey) {
    activeModalTab = tabKey;
    const tabs = ["goals", "role", "priority", "annexures"];
    tabs.forEach(t => {
      const btn = document.getElementById(`tpTabBtn${t.charAt(0).toUpperCase() + t.slice(1)}`);
      const pane = document.getElementById(`tpTabPane${t.charAt(0).toUpperCase() + t.slice(1)}`);
      if (btn) btn.classList.toggle("active", t === tabKey);
      if (pane) pane.classList.toggle("active", t === tabKey);
    });
    const tabsBar = document.querySelector("#tpModal .tp-modal-tabs");
    if (tabsBar) tabsBar.scrollLeft = 0;
  }

  function renderAllModalTabs(roleId) {
    renderGoalsTab(roleId);
    renderRoleTab(roleId);
    renderPriorityTab(roleId);
    renderAnnexuresTab(roleId);
  }

  // 1. Goals Tab
  function renderGoalsTab(roleId) {
    const roleData = getRoleData(roleId);
    const goals = roleData.goals || [];

    document.getElementById("tpGoalsCountText").textContent = `${goals.length} Goals`;
    const totalWeight = goals.reduce((acc, g) => acc + (parseFloat(g.weight) || 0), 0);
    document.getElementById("tpGoalsWeightText").textContent = `${totalWeight}%`;

    const tbody = document.getElementById("tpGoalsTableBody");
    if (!goals.length) {
      tbody.innerHTML = `<tr><td colspan="4" class="tp-empty-table-cell">No goals recorded yet. Click <strong>Edit Goals</strong> to add scorecards.</td></tr>`;
    } else {
      tbody.innerHTML = goals.map((g, idx) => {
        const num = g.n || g.num || (idx + 1);
        const title = g.title || g.goal || `Goal ${idx + 1}`;
        const measure = g.measure || g.measures || "";
        const weightVal = parseFloat(g.weight) || 0;
        return `
          <tr>
            <td style="text-align: center; font-weight: 700; color: #4F8EF7;">${esc(num)}</td>
            <td><strong style="display:block;white-space:normal;word-break:break-word;">${esc(title)}</strong></td>
            <td class="tp-measures-cell">${formatMeasureText(measure)}</td>
            <td style="text-align: right; font-weight: 700; color: #0D9488; white-space: nowrap !important;">${weightVal}%</td>
          </tr>
        `;
      }).join("");
    }
  }

  function toggleEditGoals(isEdit) {
    const canEdit = canEditTarget(currentModalRoleId);
    if (isEdit && !canEdit) {
      toast("View-only access: You do not have permission to edit this scorecard.", "error");
      return;
    }
    tabEditStates.goals = isEdit;
    const gView = document.getElementById("tpGoalsViewContainer");
    const gEdit = document.getElementById("tpGoalsEditContainer");
    const gBtn = document.getElementById("tpEditGoalsBtn");
    const gCtrl = document.getElementById("tpEditGoalsControls");
    if (!gView || !gEdit || !gBtn || !gCtrl) return;
    gView.style.display = isEdit ? "none" : "block";
    gEdit.style.display = isEdit ? "block" : "none";
    gBtn.style.display = isEdit ? "none" : (canEdit ? "inline-flex" : "none");
    gCtrl.style.display = isEdit ? "flex" : "none";

    if (isEdit) {
      const goals = getRoleData(currentModalRoleId).goals || [];
      const listEl = document.getElementById("tpGoalsEditList");
      listEl.innerHTML = goals.map((g, idx) => {
        const numLabel = g.n || g.num || (idx + 1);
        const title = g.title || g.goal || "";
        const measure = g.measure || g.measures || "";
        const weightVal = parseFloat(g.weight) || 0;
        return `
          <div class="tp-goal-edit-card" data-idx="${idx}">
            <div class="tp-goal-edit-header">
              <span class="tp-goal-idx-badge">Goal #${numLabel}</span>
              <div class="tp-goal-weight-input-wrap">
                <label>Weight %</label>
                <input type="number" class="tp-input tp-input-weight" value="${weightVal}" min="0" max="100" oninput="window.TeamPerformance.recalcLiveWeight()">
              </div>
              <button type="button" class="tp-btn-icon-del" onclick="window.TeamPerformance.deleteGoalRow(${idx})" title="Delete Goal">&times;</button>
            </div>
            <div class="tp-form-group">
              <label>Goal Objective</label>
              <input type="text" class="tp-input tp-input-goal" value="${esc(title)}" placeholder="Enter specific goal objective...">
            </div>
            <div class="tp-form-group">
              <label>Measures & Key Deliverables</label>
              <textarea class="tp-textarea tp-input-measures" rows="3" placeholder="Itemize key performance indicators...">${esc(measure)}</textarea>
            </div>
          </div>
        `;
      }).join("") || `<div class="tp-empty-msg">No goals in this scorecard. Click <strong>+ Add Goal</strong> to create one.</div>`;
      recalcLiveWeight();
    } else {
      renderGoalsTab(currentModalRoleId);
    }
  }

  function addNewGoalRow() {
    const listEl = document.getElementById("tpGoalsEditList");
    const count = listEl.querySelectorAll(".tp-goal-edit-card").length;
    const div = document.createElement("div");
    div.className = "tp-goal-edit-card";
    div.dataset.idx = count;
    div.innerHTML = `
      <div class="tp-goal-edit-header">
        <span class="tp-goal-idx-badge">Goal #${count + 1}</span>
        <div class="tp-goal-weight-input-wrap">
          <label>Weight %</label>
          <input type="number" class="tp-input tp-input-weight" value="20" min="0" max="100" oninput="window.TeamPerformance.recalcLiveWeight()">
        </div>
        <button type="button" class="tp-btn-icon-del" onclick="window.TeamPerformance.deleteGoalRow(${count})" title="Delete Goal">&times;</button>
      </div>
      <div class="tp-form-group">
        <label>Goal Objective</label>
        <input type="text" class="tp-input tp-input-goal" value="" placeholder="Enter specific goal objective...">
      </div>
      <div class="tp-form-group">
        <label>Measures & Key Deliverables</label>
        <textarea class="tp-textarea tp-input-measures" rows="3" placeholder="Itemize key performance indicators..."></textarea>
      </div>
    `;
    listEl.appendChild(div);
    recalcLiveWeight();
  }

  function deleteGoalRow(idx) {
    const listEl = document.getElementById("tpGoalsEditList");
    const cards = listEl.querySelectorAll(".tp-goal-edit-card");
    if (cards[idx]) {
      cards[idx].remove();
      listEl.querySelectorAll(".tp-goal-edit-card").forEach((card, i) => {
        card.dataset.idx = i;
        card.querySelector(".tp-goal-idx-badge").textContent = `Goal #${i + 1}`;
        card.querySelector(".tp-btn-icon-del").setAttribute("onclick", `window.TeamPerformance.deleteGoalRow(${i})`);
      });
      recalcLiveWeight();
    }
  }

  function recalcLiveWeight() {
    const listEl = document.getElementById("tpGoalsEditList");
    if (!listEl) return;
    let total = 0;
    listEl.querySelectorAll(".tp-input-weight").forEach(inp => total += parseFloat(inp.value) || 0);
    const totalEl = document.getElementById("tpLiveWeightTotal");
    const warnEl = document.getElementById("tpLiveWeightWarning");
    if (totalEl) totalEl.textContent = `${total}%`;
    if (warnEl) {
      if (Math.abs(total - 100) > 0.01) {
        warnEl.style.display = "inline";
        warnEl.textContent = `(Warning: Total is ${total}%, standard is 100%)`;
      } else {
        warnEl.style.display = "none";
      }
    }
  }

  async function saveGoals() {
    if (!canEditTarget(currentModalRoleId)) {
      toast("Permission denied: You do not have edit access.", "error");
      return;
    }
    if (!currentModalRoleId) return;
    const listEl = document.getElementById("tpGoalsEditList");
    const updated = [];
    listEl.querySelectorAll(".tp-goal-edit-card").forEach((card, i) => {
      const goal = card.querySelector(".tp-input-goal").value.trim();
      const measures = card.querySelector(".tp-input-measures").value.trim();
      const weightVal = parseFloat(card.querySelector(".tp-input-weight").value) || 0;
      if (goal || measures) {
        updated.push({
          n: String(i + 1),
          num: i + 1,
          title: goal,
          goal: goal,
          measure: measures,
          measures: measures,
          weight: `${weightVal}%`
        });
      }
    });
    const ok = await saveRoleField(currentModalRoleId, "goals", updated);
    if (!ok) return;
    toggleEditGoals(false);
    toast("Goals & Measures saved successfully!");
  }

  // 2. Role & Responsibilities Tab
  function renderRoleTab(roleId) {
    const roleData = getRoleData(roleId);
    const viewContainer = document.getElementById("tpRoleViewContainer");
    let html = "";

    if (roleData.role) {
      html += `<div class="tp-role-overview-card"><div class="tp-role-card-label">Primary Role</div><p>${esc(roleData.role)}</p></div>`;
    }
    if (roleData.resp && roleData.resp.length) {
      html += `
        <div class="tp-resp-block">
          <div class="tp-role-card-label">Key Responsibilities (${roleData.resp.length})</div>
          <table class="tp-table tp-table-clean">
            <colgroup>
              <col style="width: 44px;">
              <col style="width: auto;">
            </colgroup>
            <tbody>
              ${roleData.resp.map((r, i) => `<tr><td style="width:44px;font-weight:700;color:#64748B;text-align:center;">${i + 1}</td><td>${esc(r)}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>
      `;
    }
    if (!html) {
      html = `<div class="tp-empty-msg">No responsibilities recorded. Click <strong>Edit Role</strong> to add items.</div>`;
    }
    viewContainer.innerHTML = html;
  }

  function toggleEditRole(isEdit) {
    const canEdit = canEditTarget(currentModalRoleId);
    if (isEdit && !canEdit) {
      toast("View-only access: You do not have permission to edit this scorecard.", "error");
      return;
    }
    tabEditStates.role = isEdit;
    const rView = document.getElementById("tpRoleViewContainer");
    const rEdit = document.getElementById("tpRoleEditContainer");
    const rBtn = document.getElementById("tpEditRoleBtn");
    const rCtrl = document.getElementById("tpEditRoleControls");
    if (!rView || !rEdit || !rBtn || !rCtrl) return;
    rView.style.display = isEdit ? "none" : "block";
    rEdit.style.display = isEdit ? "block" : "none";
    rBtn.style.display = isEdit ? "none" : (canEdit ? "inline-flex" : "none");
    rCtrl.style.display = isEdit ? "flex" : "none";

    if (isEdit) {
      const roleData = getRoleData(currentModalRoleId);
      document.getElementById("tpInputRoleOverview").value = roleData.role || "";
      const respListEl = document.getElementById("tpRespEditList");
      respListEl.innerHTML = (roleData.resp || []).map((r, idx) => `
        <div class="tp-edit-row" data-idx="${idx}">
          <span class="tp-row-idx">#${idx + 1}</span>
          <textarea class="tp-textarea tp-resp-item" rows="2" placeholder="Responsibility item...">${esc(r)}</textarea>
          <button type="button" class="tp-btn-icon-del" onclick="this.parentElement.remove()" title="Delete">&times;</button>
        </div>
      `).join("");
    } else {
      renderRoleTab(currentModalRoleId);
    }
  }

  function addNewRespRow() {
    const listEl = document.getElementById("tpRespEditList");
    const count = listEl.querySelectorAll(".tp-edit-row").length;
    const div = document.createElement("div");
    div.className = "tp-edit-row";
    div.dataset.idx = count;
    div.innerHTML = `
      <span class="tp-row-idx">#${count + 1}</span>
      <textarea class="tp-textarea tp-resp-item" rows="2" placeholder="Enter new responsibility item..."></textarea>
      <button type="button" class="tp-btn-icon-del" onclick="this.parentElement.remove()" title="Delete">&times;</button>
    `;
    listEl.appendChild(div);
  }

  async function saveRole() {
    if (!canEditTarget(currentModalRoleId)) {
      toast("Permission denied: You do not have edit access.", "error");
      return;
    }
    if (!currentModalRoleId) return;
    const overview = document.getElementById("tpInputRoleOverview").value.trim();
    const respItems = [];
    document.querySelectorAll("#tpRespEditList .tp-resp-item").forEach(t => {
      const v = t.value.trim();
      if (v) respItems.push(v);
    });
    const ok = await saveRolePatch(currentModalRoleId, { role: overview, resp: respItems });
    if (!ok) return;
    toggleEditRole(false);
    toast("Role & Responsibilities saved successfully!");
  }

  // 3. 3 Months Priority Tab
  function renderPriorityTab(roleId) {
    const roleData = getRoleData(roleId);
    const priorities = roleData.priority || [];
    const viewContainer = document.getElementById("tpPriorityViewContainer");

    if (!priorities.length) {
      viewContainer.innerHTML = `<div class="tp-empty-msg">No 3-month priority items set. Click <strong>Edit Priority</strong> to add.</div>`;
      return;
    }

    let html = `
      <table class="tp-table">
        <thead>
          <tr>
            <th style="width: 44px; text-align: center;">#</th>
            <th style="width: 30%;">Strategic Goal</th>
            <th style="width: auto;">Priority Focus & Key Actions</th>
          </tr>
        </thead>
        <tbody>
          ${priorities.map((p, idx) => {
            const num = (p && typeof p === "object" && p.n) ? p.n : (idx + 1);
            const goal = (p && typeof p === "object") ? (p.goal || "") : String(p);
            const focus = (p && typeof p === "object") ? (p.focus || "") : "";
            return `
              <tr>
                <td style="text-align: center; font-weight: 700; color: #D97706;">${num}</td>
                <td><strong style="display:block;white-space:normal;word-break:break-word;">${esc(goal)}</strong></td>
                <td class="tp-measures-cell">${renderMultiline(focus)}</td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    `;

    viewContainer.innerHTML = html;
  }

  function toggleEditPriority(isEdit) {
    const canEdit = canEditTarget(currentModalRoleId);
    if (isEdit && !canEdit) {
      toast("View-only access: You do not have permission to edit this scorecard.", "error");
      return;
    }
    tabEditStates.priority = isEdit;
    const pView = document.getElementById("tpPriorityViewContainer");
    const pEdit = document.getElementById("tpPriorityEditContainer");
    const pBtn = document.getElementById("tpEditPriorityBtn");
    const pCtrl = document.getElementById("tpEditPriorityControls");
    if (!pView || !pEdit || !pBtn || !pCtrl) return;
    pView.style.display = isEdit ? "none" : "block";
    pEdit.style.display = isEdit ? "block" : "none";
    pBtn.style.display = isEdit ? "none" : (canEdit ? "inline-flex" : "none");
    pCtrl.style.display = isEdit ? "flex" : "none";

    if (isEdit) {
      const priorities = getRoleData(currentModalRoleId).priority || [];
      const listEl = document.getElementById("tpPriorityEditList");
      listEl.innerHTML = priorities.map((p, idx) => {
        const goal = (p && typeof p === "object") ? (p.goal || "") : String(p);
        const focus = (p && typeof p === "object") ? (p.focus || "") : "";
        return `
          <div class="tp-priority-edit-card" data-idx="${idx}">
            <div class="tp-goal-edit-header">
              <span class="tp-priority-idx-badge">Priority #${idx + 1}</span>
              <button type="button" class="tp-btn-icon-del" onclick="this.closest('.tp-priority-edit-card').remove()" title="Delete">&times;</button>
            </div>
            <div class="tp-form-group">
              <label>Goal / Objective</label>
              <input type="text" class="tp-input tp-priority-goal" value="${esc(goal)}" placeholder="Enter strategic priority goal...">
            </div>
            <div class="tp-form-group">
              <label>Focus Description &amp; Actions</label>
              <textarea class="tp-textarea tp-priority-focus" rows="3" placeholder="Describe specific actions, milestones, and deliverables...">${esc(focus)}</textarea>
            </div>
          </div>
        `;
      }).join("") || `<div class="tp-empty-msg">No priorities defined. Click <strong>+ Add Priority Item</strong> below.</div>`;
    } else {
      renderPriorityTab(currentModalRoleId);
    }
  }

  function addNewPriorityRow() {
    const listEl = document.getElementById("tpPriorityEditList");
    const count = listEl.querySelectorAll(".tp-priority-edit-card").length;
    const div = document.createElement("div");
    div.className = "tp-priority-edit-card";
    div.dataset.idx = count;
    div.innerHTML = `
      <div class="tp-goal-edit-header">
        <span class="tp-priority-idx-badge">Priority #${count + 1}</span>
        <button type="button" class="tp-btn-icon-del" onclick="this.closest('.tp-priority-edit-card').remove()" title="Delete">&times;</button>
      </div>
      <div class="tp-form-group">
        <label>Goal / Objective</label>
        <input type="text" class="tp-input tp-priority-goal" value="" placeholder="Enter strategic priority goal...">
      </div>
      <div class="tp-form-group">
        <label>Focus Description &amp; Actions</label>
        <textarea class="tp-textarea tp-priority-focus" rows="3" placeholder="Describe specific actions, milestones, and deliverables..."></textarea>
      </div>
    `;
    listEl.appendChild(div);
  }

  async function savePriority() {
    if (!canEditTarget(currentModalRoleId)) {
      toast("Permission denied: You do not have edit access.", "error");
      return;
    }
    if (!currentModalRoleId) return;
    const updated = [];
    document.querySelectorAll("#tpPriorityEditList .tp-priority-edit-card").forEach((card, i) => {
      const goal = card.querySelector(".tp-priority-goal").value.trim();
      const focus = card.querySelector(".tp-priority-focus").value.trim();
      if (goal || focus) {
        updated.push({ n: i + 1, goal: goal || `Priority ${i + 1}`, focus });
      }
    });
    const ok = await saveRoleField(currentModalRoleId, "priority", updated);
    if (!ok) return;
    toggleEditPriority(false);
    toast("3 Months Priority saved successfully!");
  }

  // 4. Annexures Tab (Visual Table & Spreadsheet Editor)
  function renderAnnexuresTab(roleId) {
    const roleData = getRoleData(roleId);
    const annexures = roleData.annexures || [];
    const viewContainer = document.getElementById("tpAnnexuresViewContainer");

    if (!annexures.length) {
      viewContainer.innerHTML = `<div class="tp-empty-msg">No annexures available for this role. Click <strong>Edit Annexures</strong> to attach data.</div>`;
      return;
    }

    let html = `<div class="tp-annexures-list">`;
    annexures.forEach((ann, idx) => {
      const title = (ann && typeof ann === "object") ? (ann.title || `Annexure ${idx + 1}`) : `Annexure ${idx + 1}`;
      const content = (ann && typeof ann === "object") ? (ann.content || "") : String(ann);

      html += `
        <div class="tp-annexure-card open">
          <div class="tp-annexure-header" onclick="this.parentElement.classList.toggle('open')">
            <span class="tp-annexure-title">${esc(title)}</span>
            <span class="tp-annexure-chevron">&#9660;</span>
          </div>
          <div class="tp-annexure-body">
            ${content}
          </div>
        </div>
      `;
    });
    html += `</div>`;

    viewContainer.innerHTML = html;
  }

  function prepareVisualEditorHtml(rawContent) {
    if (!rawContent || !rawContent.trim()) {
      return `
        <div class="tp-table-editor-wrapper">
          <table class="annex-table tp-editable-annex-table">
            <thead>
              <tr>
                <th class="tp-editable-cell" contenteditable="true">#</th>
                <th class="tp-editable-cell" contenteditable="true">Item / Category</th>
                <th class="tp-editable-cell center" contenteditable="true">Achieved</th>
                <th class="tp-editable-cell center" contenteditable="true">Target</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="tp-editable-cell" contenteditable="true">1</td>
                <td class="tp-editable-cell" contenteditable="true">Category A</td>
                <td class="tp-editable-cell center" contenteditable="true">10</td>
                <td class="tp-editable-cell center" contenteditable="true">20</td>
              </tr>
              <tr>
                <td class="tp-editable-cell" contenteditable="true">2</td>
                <td class="tp-editable-cell" contenteditable="true">Category B</td>
                <td class="tp-editable-cell center" contenteditable="true">15</td>
                <td class="tp-editable-cell center" contenteditable="true">25</td>
              </tr>
            </tbody>
          </table>
          <div class="tp-table-toolbar">
            <span class="tp-tbl-tool-label">Table Controls:</span>
            <button type="button" class="tp-table-btn" onclick="window.TeamPerformance.tableAddRow(this)">+ Add Row</button>
            <button type="button" class="tp-table-btn" onclick="window.TeamPerformance.tableAddCol(this)">+ Add Column</button>
            <button type="button" class="tp-table-btn tp-table-btn-danger" onclick="window.TeamPerformance.tableDelRow(this)">&minus; Remove Row</button>
            <button type="button" class="tp-table-btn tp-table-btn-danger" onclick="window.TeamPerformance.tableDelCol(this)">&minus; Remove Column</button>
          </div>
        </div>
        <p class="annex-note tp-editable-text" contenteditable="true">Click here to write notes or guidelines...</p>
      `;
    }

    const temp = document.createElement("div");
    temp.innerHTML = rawContent;

    const tables = temp.querySelectorAll("table");
    tables.forEach(table => {
      table.classList.add("tp-editable-annex-table");
      table.querySelectorAll("th, td").forEach(cell => {
        cell.setAttribute("contenteditable", "true");
        cell.classList.add("tp-editable-cell");
      });

      const wrapper = document.createElement("div");
      wrapper.className = "tp-table-editor-wrapper";
      table.parentNode.insertBefore(wrapper, table);
      wrapper.appendChild(table);

      const toolbar = document.createElement("div");
      toolbar.className = "tp-table-toolbar";
      toolbar.innerHTML = `
        <span class="tp-tbl-tool-label">Table Controls:</span>
        <button type="button" class="tp-table-btn" onclick="window.TeamPerformance.tableAddRow(this)">+ Add Row</button>
        <button type="button" class="tp-table-btn" onclick="window.TeamPerformance.tableAddCol(this)">+ Add Column</button>
        <button type="button" class="tp-table-btn tp-table-btn-danger" onclick="window.TeamPerformance.tableDelRow(this)">&minus; Remove Row</button>
        <button type="button" class="tp-table-btn tp-table-btn-danger" onclick="window.TeamPerformance.tableDelCol(this)">&minus; Remove Column</button>
      `;
      wrapper.appendChild(toolbar);
    });

    temp.querySelectorAll("p, div").forEach(el => {
      if (!el.classList.contains("tp-table-editor-wrapper") && !el.classList.contains("tp-table-toolbar") && !el.querySelector("table")) {
        el.setAttribute("contenteditable", "true");
        el.classList.add("tp-editable-text");
      }
    });

    return temp.innerHTML;
  }

  function cleanVisualEditorHtml(container) {
    if (!container) return "";
    const clone = container.cloneNode(true);

    clone.querySelectorAll(".tp-table-toolbar").forEach(tb => tb.remove());

    clone.querySelectorAll(".tp-table-editor-wrapper").forEach(wrapper => {
      const table = wrapper.querySelector("table");
      if (table) {
        wrapper.parentNode.insertBefore(table, wrapper);
      }
      wrapper.remove();
    });

    clone.querySelectorAll("[contenteditable]").forEach(el => {
      el.removeAttribute("contenteditable");
      el.classList.remove("tp-editable-cell", "tp-editable-text", "tp-editable-annex-table");
      if (!el.getAttribute("class")?.trim()) el.removeAttribute("class");
    });

    return clone.innerHTML.trim();
  }

  function tableAddRow(btn) {
    const wrapper = btn.closest(".tp-table-editor-wrapper");
    if (!wrapper) return;
    const table = wrapper.querySelector("table");
    let tbody = table.querySelector("tbody") || table;
    const firstRow = table.querySelector("tr");
    const colCount = firstRow ? firstRow.children.length : 3;

    const tr = document.createElement("tr");
    const existingRows = tbody.querySelectorAll("tr").length;
    for (let i = 0; i < colCount; i++) {
      const td = document.createElement("td");
      td.setAttribute("contenteditable", "true");
      td.className = "tp-editable-cell";
      if (firstRow.children[i]?.classList.contains("center")) td.classList.add("center");
      td.textContent = (i === 0 && !isNaN(Number(firstRow.children[0]?.textContent))) ? (existingRows + 1) : "";
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
    tr.children[Math.min(1, colCount - 1)].focus();
  }

  function tableAddCol(btn) {
    const wrapper = btn.closest(".tp-table-editor-wrapper");
    if (!wrapper) return;
    const table = wrapper.querySelector("table");
    const thead = table.querySelector("thead");
    if (thead) {
      thead.querySelectorAll("tr").forEach(r => {
        const th = document.createElement("th");
        th.setAttribute("contenteditable", "true");
        th.className = "tp-editable-cell";
        th.textContent = "New Col";
        r.appendChild(th);
      });
    }
    const tbody = table.querySelector("tbody") || table;
    tbody.querySelectorAll("tr").forEach(r => {
      const td = document.createElement("td");
      td.setAttribute("contenteditable", "true");
      td.className = "tp-editable-cell";
      td.textContent = "";
      r.appendChild(td);
    });
  }

  function tableDelRow(btn) {
    const wrapper = btn.closest(".tp-table-editor-wrapper");
    if (!wrapper) return;
    const tbody = wrapper.querySelector("tbody") || wrapper.querySelector("table");
    const rows = tbody.querySelectorAll("tr");
    if (rows.length > 1) {
      rows[rows.length - 1].remove();
    }
  }

  function tableDelCol(btn) {
    const wrapper = btn.closest(".tp-table-editor-wrapper");
    if (!wrapper) return;
    const table = wrapper.querySelector("table");
    table.querySelectorAll("tr").forEach(r => {
      if (r.children.length > 1) {
        r.lastElementChild.remove();
      }
    });
  }

  function addTableToAnnexure(btn) {
    const card = btn.closest(".tp-annexure-edit-card");
    const editor = card.querySelector(".tp-annex-visual-editor-box");
    const div = document.createElement("div");
    div.innerHTML = prepareVisualEditorHtml("");
    while (div.firstChild) {
      editor.appendChild(div.firstChild);
    }
  }

  function addNoteToAnnexure(btn) {
    const card = btn.closest(".tp-annexure-edit-card");
    const editor = card.querySelector(".tp-annex-visual-editor-box");
    const p = document.createElement("p");
    p.className = "annex-note tp-editable-text";
    p.setAttribute("contenteditable", "true");
    p.textContent = "Click here to add notes or description...";
    editor.appendChild(p);
    p.focus();
  }

  function toggleEditAnnexures(isEdit) {
    const canEdit = canEditTarget(currentModalRoleId);
    if (isEdit && !canEdit) {
      toast("View-only access: You do not have permission to edit this scorecard.", "error");
      return;
    }
    tabEditStates.annexures = isEdit;
    const aView = document.getElementById("tpAnnexuresViewContainer");
    const aEdit = document.getElementById("tpAnnexuresEditContainer");
    const aBtn = document.getElementById("tpEditAnnexuresBtn");
    const aCtrl = document.getElementById("tpEditAnnexuresControls");
    if (!aView || !aEdit || !aBtn || !aCtrl) return;
    aView.style.display = isEdit ? "none" : "block";
    aEdit.style.display = isEdit ? "block" : "none";
    aBtn.style.display = isEdit ? "none" : (canEdit ? "inline-flex" : "none");
    aCtrl.style.display = isEdit ? "flex" : "none";

    if (isEdit) {
      const annexures = getRoleData(currentModalRoleId).annexures || [];
      const listEl = document.getElementById("tpAnnexuresEditList");
      listEl.innerHTML = annexures.map((ann, idx) => {
        const title = (ann && typeof ann === "object") ? (ann.title || "") : `Annexure ${idx + 1}`;
        const content = (ann && typeof ann === "object") ? (ann.content || "") : String(ann);
        return `
          <div class="tp-annexure-edit-card" data-idx="${idx}">
            <div class="tp-goal-edit-header">
              <span class="tp-annex-idx-badge">Annexure #${idx + 1}</span>
              <button type="button" class="tp-btn-icon-del" onclick="this.closest('.tp-annexure-edit-card').remove()" title="Delete Annexure">&times;</button>
            </div>
            <div class="tp-form-group">
              <label>Annexure Title</label>
              <input type="text" class="tp-input tp-annex-title" value="${esc(title)}" placeholder="e.g. Annexure A — Systemic Impact Targets">
            </div>
            <div class="tp-form-group">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                <label style="margin:0;">Interactive Table &amp; Description (Click any cell to edit directly):</label>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="tp-table-btn" onclick="window.TeamPerformance.addTableToAnnexure(this)">+ Add Table</button>
                  <button type="button" class="tp-table-btn" onclick="window.TeamPerformance.addNoteToAnnexure(this)">+ Add Note</button>
                </div>
              </div>
              <div class="tp-annex-visual-editor-box">
                ${prepareVisualEditorHtml(content)}
              </div>
            </div>
          </div>
        `;
      }).join("") || `<div class="tp-empty-msg">No annexures recorded. Click <strong>+ Add Annexure</strong> below.</div>`;
    } else {
      renderAnnexuresTab(currentModalRoleId);
    }
  }

  function addNewAnnexureRow() {
    const listEl = document.getElementById("tpAnnexuresEditList");
    const count = listEl.querySelectorAll(".tp-annexure-edit-card").length;
    const div = document.createElement("div");
    div.className = "tp-annexure-edit-card";
    div.dataset.idx = count;
    div.innerHTML = `
      <div class="tp-goal-edit-header">
        <span class="tp-annex-idx-badge">Annexure #${count + 1}</span>
        <button type="button" class="tp-btn-icon-del" onclick="this.closest('.tp-annexure-edit-card').remove()" title="Delete Annexure">&times;</button>
      </div>
      <div class="tp-form-group">
        <label>Annexure Title</label>
        <input type="text" class="tp-input tp-annex-title" value="" placeholder="e.g. Annexure B — Performance Metrics">
      </div>
      <div class="tp-form-group">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
          <label style="margin:0;">Interactive Table &amp; Description (Click any cell to edit directly):</label>
          <div style="display:flex;gap:6px;">
            <button type="button" class="tp-table-btn" onclick="window.TeamPerformance.addTableToAnnexure(this)">+ Add Table</button>
            <button type="button" class="tp-table-btn" onclick="window.TeamPerformance.addNoteToAnnexure(this)">+ Add Note</button>
          </div>
        </div>
        <div class="tp-annex-visual-editor-box">
          ${prepareVisualEditorHtml("")}
        </div>
      </div>
    `;
    listEl.appendChild(div);
  }

  async function saveAnnexures() {
    if (!canEditTarget(currentModalRoleId)) {
      toast("Permission denied: You do not have edit access.", "error");
      return;
    }
    if (!currentModalRoleId) return;
    const updated = [];
    document.querySelectorAll("#tpAnnexuresEditList .tp-annexure-edit-card").forEach((card, i) => {
      const title = card.querySelector(".tp-annex-title").value.trim();
      const editorBox = card.querySelector(".tp-annex-visual-editor-box");
      const cleanContent = cleanVisualEditorHtml(editorBox);
      if (title || cleanContent) {
        updated.push({ title: title || `Annexure ${i + 1}`, content: cleanContent });
      }
    });
    const ok = await saveRoleField(currentModalRoleId, "annexures", updated);
    if (!ok) return;
    toggleEditAnnexures(false);
    toast("Annexures saved successfully!");
  }

  async function resetDefaultAll() {
    if (!currentModalRoleId) return;
    if (!canEditTarget(currentModalRoleId)) {
      toast("Permission denied: You do not have edit access.", "error");
      return;
    }
    if (confirm("Reset ALL data for this role back to the original organization template?")) {
      const ok = await resetRoleToTemplate(currentModalRoleId);
      if (!ok) return;
      renderAllModalTabs(currentModalRoleId);
      toggleEditGoals(false);
      toggleEditRole(false);
      toggleEditPriority(false);
      toggleEditAnnexures(false);
      toast("Restored default template data.");
    }
  }

  function toast(msg, type) {
    if (typeof window.showToast === "function") {
      window.showToast(msg, type);
    } else if (typeof window.notify === "function") {
      window.notify(msg, type === "error" ? "error" : "success");
    } else if (type === "error") {
      console.error("[Toast]", msg);
    } else {
      console.log("[Toast]", msg);
    }
  }

  // --- Search & Filters ---

  function applySearchHighlights() {
    if (!searchQuery) return;
    const q = searchQuery.toLowerCase();
    const container = document.getElementById("tpTreeContainer");
    if (!container) return;

    // 1. Highlight matching PO rows in field hierarchy
    const poRows = container.querySelectorAll(".tp-po-row");
    poRows.forEach(row => {
      const txt = (row.textContent || "").toLowerCase();
      if (txt.includes(q)) {
        row.classList.add("tp-matched-row");
        const parentDst = row.closest(".tp-district-card");
        if (parentDst) parentDst.classList.add("tp-matched");
      }
    });

    // 2. Highlight matching cards across all views (Org root, Subdepartments, Field divisions, PMs, State Lead)
    const cards = container.querySelectorAll(".tp-card, .tp-district-card");
    cards.forEach(card => {
      const txt = (card.textContent || "").toLowerCase();
      const click = (card.getAttribute("onclick") || "").toLowerCase();
      if (txt.includes(q) || click.includes(q)) {
        card.classList.add("tp-matched");
      }
    });

    // 3. Drilldown cards in Org root view that have matching employees inside
    if (activeOrgView === "org") {
      const staff = (liveEmployees && liveEmployees.length) ? liveEmployees : CACHED_PROGRAM_STAFF;
      const matchingStaff = (staff || []).filter(e => {
        if (!isActiveEmployee(e)) return false;
        const n = (e.Name || "").toLowerCase();
        const d = (e.Designation || "").toLowerCase();
        const dept = (e.Dept || "").toLowerCase();
        const m = (e["Reporting manager"] || e.reportingManager || "").toLowerCase();
        return n.includes(q) || d.includes(q) || dept.includes(q) || m.includes(q);
      });

      if (matchingStaff.length > 0) {
        cards.forEach(card => {
          const click = card.getAttribute("onclick") || "";
          if (card.classList.contains("tp-card-prog-impl") || click.includes("'program-impl'")) {
            const hasField = matchingStaff.some(e => {
              const dept = (e.Dept || "").toLowerCase();
              const des = (e.Designation || "").toLowerCase();
              return dept.includes("program implementation") || /project officer|program manager|division manager|state lead/i.test(des);
            });
            if (hasField) card.classList.add("tp-matched");
          }
          if (click.includes("'curations'")) {
            const hasCur = matchingStaff.some(e => /content|curation/i.test(e.Dept || "") || /content|curation/i.test(e.Designation || ""));
            if (hasCur) card.classList.add("tp-matched");
          }
          if (click.includes("'itops'")) {
            const hasIt = matchingStaff.some(e => /it ops|information technology|technical lead/i.test(e.Dept || "") || /it ops|technical lead/i.test(e.Designation || ""));
            if (hasIt) card.classList.add("tp-matched");
          }
          if (click.includes("'prog-insights'")) {
            const hasIns = matchingStaff.some(e => /insights/i.test(e.Dept || "") || /insights/i.test(e.Designation || ""));
            if (hasIns) card.classList.add("tp-matched");
          }
          if (click.includes("'prod-enable'")) {
            const hasProd = matchingStaff.some(e => /product|enablement/i.test(e.Dept || "") || /product|enablement/i.test(e.Designation || ""));
            if (hasProd) card.classList.add("tp-matched");
          }
          if (click.includes("'community-marketing'")) {
            const hasMkt = matchingStaff.some(e => /marketing|community/i.test(e.Dept || "") || /marketing|community/i.test(e.Designation || ""));
            if (hasMkt) card.classList.add("tp-matched");
          }
          if (click.includes("'partnerships'")) {
            const hasPart = matchingStaff.some(e => /fundrais|partnership|reporting & research/i.test(e.Dept || "") || /partnership|founder's office|grant/i.test(e.Designation || ""));
            if (hasPart) card.classList.add("tp-matched");
          }
        });
      }
    }
  }

  function onSearch(query) {
    searchQuery = (query || "").trim();
    const clearBtn = document.getElementById("tpSearchClear");
    const summaryEl = document.getElementById("tpSearchSummary");
    const summaryText = document.getElementById("tpSearchSummaryText");

    if (clearBtn) clearBtn.style.display = searchQuery ? "block" : "none";

    if (searchQuery) {
      expandAll();
    }

    renderTree();

    if (searchQuery) {
      const allMatched = Array.from(document.querySelectorAll(".tp-matched, .tp-matched-row")).filter(el => {
        if (el.classList.contains("tp-district-card") && el.querySelector(".tp-matched-row")) {
          return false;
        }
        return true;
      });

      if (summaryEl && summaryText) {
        summaryEl.style.display = "flex";
        summaryText.textContent = `Found ${allMatched.length} match(es) for "${searchQuery}"`;
      }
      if (allMatched.length > 0) {
        allMatched[0].scrollIntoView({ behavior: "smooth", block: "center" });
      }
    } else {
      if (summaryEl) summaryEl.style.display = "none";
    }
  }

  function clearSearch() {
    searchQuery = "";
    const inp = document.getElementById("tpSearchInput");
    if (inp) inp.value = "";
    collapseAll();
    onSearch("");
  }

  function setState(state) {
    activeState = state;
    document.getElementById("tpSegMH")?.classList.toggle("active", state === "MH");
    document.getElementById("tpSegCH")?.classList.toggle("active", state === "CH");
    document.getElementById("tpSegMP")?.classList.toggle("active", state === "MP");
    document.getElementById("tpSegBR")?.classList.toggle("active", state === "BR");

    expandedDivisions.clear();
    renderDivisionPills();
    renderTree();
  }

  // --- Mount ---
  async function mount() {
    const qView = (typeof window !== "undefined" && window.location) ? new URLSearchParams(window.location.search).get("view") : null;
    switchView(qView || activeView || "progress");

    loadLocalEditors();
    loadLocalHierarchyConfig();
    await checkPermissions();
    await initLiveData();
    await syncFirestoreEditors();
    await checkPermissions();
    renderDivisionPills();
    renderTree();
    updateHeaderForOrgView();
    updateToolbarAdminUI();

    const viewport = document.getElementById("tpViewport");
    if (viewport && !viewport.__scrollAttached) {
      viewport.__scrollAttached = true;
      viewport.addEventListener("scroll", scheduleConnectorUpdate, { passive: true });
    }
    window.addEventListener("resize", scheduleConnectorUpdate, { passive: true });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(scheduleConnectorUpdate);
    }
    if (window.ResizeObserver) {
      const canvas = document.getElementById("tpCanvas");
      const tree = document.getElementById("tpTreeContainer");
      if (!window.__tpResizeObserver) {
        window.__tpResizeObserver = new window.ResizeObserver(scheduleConnectorUpdate);
      }
      if (canvas && !canvas.__roAttached) {
        canvas.__roAttached = true;
        window.__tpResizeObserver.observe(canvas);
      }
      if (tree && !tree.__roAttached) {
        tree.__roAttached = true;
        window.__tpResizeObserver.observe(tree);
      }
      const rootCard = document.querySelector(".tp-card-root");
      if (rootCard) {
        window.__tpResizeObserver.observe(rootCard);
      }
    }
  }

  const MODAL_SCROLL_SELECTOR = ".tp-editors-list, .tp-modal-body, .tp-prog-body, #tpProgModalRosterBody, .tp-hist-modal-card, .tp-wops-modal-body";

  function findActiveScrollable(target) {
    let el = target;
    while (el && el !== document && el !== document.documentElement) {
      if (el.nodeType === 1 && typeof el.matches === "function" && el.matches(MODAL_SCROLL_SELECTOR)) {
        if ((el.scrollHeight || 0) > (el.clientHeight || 0) + 1) {
          return el;
        }
      }
      el = el.parentElement || el.parentNode;
    }
    return null;
  }

  // Prevent wheel events on modal overlay backdrops from scrolling background
  if (typeof document !== "undefined") {
    document.addEventListener("wheel", function (e) {
      const activeOverlay = document.querySelector(".tp-modal-overlay.open, .tp-hist-modal-overlay, .tp-wops-modal-backdrop");
      if (!activeOverlay) return;

      const scrollable = findActiveScrollable(e.target);
      if (!scrollable) {
        const insideDialog = e.target && typeof e.target.closest === "function" &&
          e.target.closest(".tp-modal-dialog, .tp-prog-modal-dialog, .tp-hist-modal-card, .tp-wops-modal-card");
        if (!insideDialog) {
          e.preventDefault();
        }
        return;
      }

      // Inside an overflowing scrollable container: prevent overscroll chaining at its own boundaries
      const atTop = scrollable.scrollTop <= 0 && e.deltaY < 0;
      const atBottom = (scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1) && e.deltaY > 0;
      if (atTop || atBottom) {
        e.preventDefault();
      }
    }, { passive: false });
  }

  function switchView(viewName) {
    if (viewName === "weekly-ops") {
      viewName = "progress"; // Operation Tracker is temporarily on hold / disabled
    }
    document.body.classList.remove('tp-modal-open');
    savedContentScrollTop = 0;
    const contentArea = document.querySelector('.content-area') || document.getElementById('pageContent');
    if (contentArea && contentArea.scrollTop) {
      contentArea.scrollTop = 0;
    }
    if (typeof window.scrollTo === 'function') {
      window.scrollTo(0, 0);
    }
    activeView = viewName;
    const isSmart = viewName === "smart-goals";
    const isProgress = viewName === "progress" || viewName === "review-progress" || viewName === "program-progress";
    const isHist = viewName === "historical" || viewName === "internal" || viewName === "external";
    const isWeeklyOps = viewName === "weekly-ops";

    const smartView = document.getElementById("tpSmartGoalsView");
    const progView = document.getElementById("tpProgressView");
    const histView = document.getElementById("tpHistoricalView");
    const opsView = document.getElementById("tpWeeklyOpsView");

    const smartTabBtn = document.getElementById("tpViewTabSmartGoals");
    const progTabBtn = document.getElementById("tpViewTabProgress");
    const histTabBtn = document.getElementById("tpViewTabHistorical");
    const opsTabBtn = document.getElementById("tpViewTabWeeklyOps");

    if (smartView) smartView.style.display = isSmart ? "block" : "none";
    if (progView) progView.style.display = isProgress ? "block" : "none";
    if (histView) histView.style.display = isHist ? "block" : "none";
    if (opsView) opsView.style.display = isWeeklyOps ? "block" : "none";

    if (smartTabBtn) smartTabBtn.classList.toggle("active", isSmart);
    if (progTabBtn) progTabBtn.classList.toggle("active", isProgress);
    if (histTabBtn) histTabBtn.classList.toggle("active", isHist);
    if (opsTabBtn) opsTabBtn.classList.toggle("active", isWeeklyOps);

    if (isSmart) {
      scheduleConnectorUpdate();
    } else if (isProgress) {
      if (window.ProgressModule && typeof window.ProgressModule.init === 'function') {
        window.ProgressModule.init();
      }
      if (viewName === "program-progress" && window.ProgressModule && typeof window.ProgressModule.setSubTab === 'function') {
        window.ProgressModule.setSubTab('program');
      } else if (viewName === "review-progress" && window.ProgressModule && typeof window.ProgressModule.setSubTab === 'function') {
        window.ProgressModule.setSubTab('review');
      }
    } else if (isHist) {
      const ds = (viewName === 'internal') ? 'internal' : 'external';
      if (window.HistoricalModule) {
        if (typeof window.HistoricalModule.init === 'function') {
          window.HistoricalModule.init();
        }
        if (typeof window.HistoricalModule.setDataSource === 'function') {
          window.HistoricalModule.setDataSource(ds);
        }
      }
    } else if (isWeeklyOps) {
      if (window.WeeklyOpsModule && typeof window.WeeklyOpsModule.init === 'function') {
        window.WeeklyOpsModule.init();
      }
    }
  }

  // Close on Escape key press & Enter on #tpNewEditorEmail
  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target && e.target.id === "tpNewEditorEmail") {
      e.preventDefault();
      grantEditorAccess();
      return;
    }
    if (e.key === "Escape") {
      const modal = document.getElementById("tpModal");
      if (modal && modal.classList.contains("open")) {
        closeModal();
      }
      const edModal = document.getElementById("tpEditorsModal");
      if (edModal && (edModal.style.display === "flex" || edModal.classList.contains("open"))) {
        closeEditorsModal();
      }
      const progModal = document.getElementById("tpProgModal");
      if (progModal && (progModal.style.display !== "none" || progModal.classList.contains("open"))) {
        if (window.ProgressModule && typeof window.ProgressModule.closeModal === "function") {
          window.ProgressModule.closeModal();
        }
      }
      if (window.HistoricalModule && typeof window.HistoricalModule.closeDistrictDrawer === "function") {
        window.HistoricalModule.closeDistrictDrawer();
      }
      if (window.WeeklyOpsModule && typeof window.WeeklyOpsModule.closeModal === "function") {
        window.WeeklyOpsModule.closeModal();
      }
      unlockBackgroundScroll();
    }
  });

  // Public API
  window.TeamPerformance = {
    mount,
    initLiveData,
    buildOperationalTree,
    getRoleData,
    openEditorsModal,
    closeEditorsModal,
    switchEditorsTab,
    onGlobalEditorSearch,
    onHierarchySearch,
    clearHierarchySearch,
    setHierarchyFilter,
    grantEditorAccess,
    revokeEditorAccess,
    toggleManageEditorsDelegate,
    toggleHierarchyRule,
    revokeHierarchyAccess,
    restoreHierarchyAccess,
    checkPermissions,
    canCurrentUserEdit: (roleId) => (roleId !== undefined ? canEditTarget(roleId) : canEditUser),
    canCurrentUserManageEditors: () => canManageEditors,
    canEditTarget,
    isCurrentUserAdmin: () => isAdminUser,
    switchView,
    switchOrgView,
    setState,
    toggleDivision,
    expandAll,
    collapseAll,
    drawConnectors: scheduleConnectorUpdate,
    onSearch,
    clearSearch,
    openModal,
    closeModal,
    lockScroll: lockBackgroundScroll,
    unlockScroll: unlockBackgroundScroll,
    toggleModalMaximize,
    switchTab,
    // Goals
    toggleEditGoals,
    addNewGoalRow,
    deleteGoalRow,
    recalcLiveWeight,
    saveGoals,
    // Role
    toggleEditRole,
    addNewRespRow,
    saveRole,
    // Priority
    toggleEditPriority,
    addNewPriorityRow,
    savePriority,
    // Annexures
    toggleEditAnnexures,
    addNewAnnexureRow,
    saveAnnexures,
    tableAddRow,
    tableAddCol,
    tableDelRow,
    tableDelCol,
    addTableToAnnexure,
    addNoteToAnnexure,
    // Progress Module helpers
    getStaffList: () => liveEmployees,
    setStaffList: (newList) => {
      if (Array.isArray(newList) && newList.length) {
        liveEmployees = newList;
        hasLiveFirestoreEmployees = true;
        dynamicTree = buildOperationalTree(liveEmployees);
        window.TEAM_PERFORMANCE_TREE = dynamicTree;
      }
    },
    getTree: () => dynamicTree || window.TEAM_PERFORMANCE_TREE,
    // Reset
    resetDefaultAll
  };

})();
