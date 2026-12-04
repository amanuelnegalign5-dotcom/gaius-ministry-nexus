# የGaius Nexus v13 የትግበራ ሁኔታ

**ሁኔታ፦ Draft / ለግምገማ ዝግጁ — ወደ Production አልተለቀቀም**

ይህ በነባሩ Gaius Nexus ላይ በተጨማሪ የተሠራ የv13 የመጀመሪያ ዙር ነው። ነባሩን የማዕከላት፣ የአባላትና የGovernance መሠረት አልተተካም።

## 1. የተጨመሩ ክፍሎች

### የማዕከላት ዝግጁነት
- Safeguarding፣ Leadership፣ Finance፣ Program Quality፣ Facility/Legal Safety የሚሉ አምስት ገለልተኛ መለኪያዎች።
- ማዕከሉ ከአምስቱም መስፈርቶች “Ready” ሳይሆን ዳይሬክተር ማጽደቅ አይችልም።

### Safeguarding
- ሚስጥራዊ ሪፖርት መቀበያ፣ የአደጋ ምደባ፣ የSafeguarding Focal Person ምደባ፣ የድጋፍ/ጥበቃ ሂደት፣ ገለልተኛ ምርመራ፣ ሪፈራልና መዝጊያ።
- የጉዳይ መዝገቦች ከመደበኛ Governance መዝገቦች ተለይተዋል።
- ዳይሬክተሮችና በጉዳዩ ላይ በተለይ የተመደቡ ሰዎች ብቻ የጉዳይ ዝርዝርን ማየት ይችላሉ።
- ሪፖርት ያቀረበው ሰው ማንነት ለተመደቡ ገምጋሚዎች አይታይም።

### Finance & Fundraising
- የETB ወጪ ጥያቄ፣ የFinance ማረጋገጫ፣ የዳይሬክተር/ተፈቀደ የማዕከል መሪ ማጽደቅ፣ የCapital ወጪ ተጨማሪ ማረጋገጫ።
- የዓመታዊ በጀት መስመር መፍጠርና የBoard Resolution ማጣቀሻ ማስመዝገብ።
- በጀት ያለው ወጪ ከተፈቀደ በጀት መስመርና ከቀሪው መጠን ጋር ይመረመራል።
- የልገሳ መዝገብ፣ የምንጭ ማረጋገጫ፣ የተለየ የደረሰኝ አወጣጥና የተገደበ ፈንድ ኮድ።
- የተገደበ ፈንድ ወጪ ከተፈቀደ በጀትና ከለጋሽ ዓላማ ጋር መጣጣሙ በFinance ይረጋገጣል።
- የባንክ ክፍያ በሁለት የተመደቡ ፈራሚዎች የማረጋገጫ መዝገብ ይይዛል። አፑ ግን ባንክ ውስጥ ገንዘብ አያስተላልፍም።

## 2. የጥበቃ ገደቦች

- Safeguarding መረጃዎች በApplication-level access control ይጠበቃሉ፤ ይህ ግን የተለየ የEncryption/Key-management የደኅንነት ማረጋገጫ አይደለም።
- በአሁኑ የRole ዝርዝር ውስጥ የተለየ Safeguarding Focal Person Role የለም፤ ዳይሬክተር የሰው መለያ በተለይ ይመድባል።
- የSafeguarding ማስረጃ ፋይል መጫን፣ የውጭ ሪፈራል፣ አውቶማቲክ ማሳወቂያና የRetention አውቶሜሽን ገና የሉም።
- Finance ሞጁሉ ሙሉ Accounting Ledger አይደለም፤ Double-entry፣ Chart of Accounts፣ የባንክ ማስታረቅ፣ የPetty Cash ፈንድ/Advance ሂደትና የDonor CRM ገና አልተጨመሩም።
- ከአፑ የማጽደቅ ገደብ በላይ የሆኑ ወጪዎች ለBoard ውሳኔ እንዲሄዱ ይታገዳሉ።

## 3. ሙከራና መልቀቂያ

- Node regression እና governance/role-isolation ሙከራዎች በGitHub Actions አልፈዋል።
- Chromium browser acceptance ሙከራም በተጠናቀቀው የGitHub Actions ሩጫ አልፏል፤ በአሁኑ የመጨረሻ commit ላይ የድጋሚ ማረጋገጫ ሩጫ ገና በሂደት ላይ ነው።
- የExecutive Board፣ Safeguarding Department እና Finance Department ግምገማ፣ ገለልተኛ የደኅንነት ምርመራ፣ Cloudflare Worker ማረጋገጫና Backup/Restore ሙከራ ከመልቀቅ በፊት ያስፈልጋሉ።
- ይህ Branch እስካሁን ወደ Production አልተለቀቀም፤ በቀጥታ የSafeguarding ጉዳይ ወይም የተቋሙ ዋና የFinance Ledger ለመጠቀም አይፈቀድም።

## 4. ኮዱን ለማየት

- Repository: https://github.com/amanuelnegalign5-dotcom/gaius-ministry-nexus
- v13 Branch: https://github.com/amanuelnegalign5-dotcom/gaius-ministry-nexus/tree/v13/center-readiness-gates
- Pull Request: https://github.com/amanuelnegalign5-dotcom/gaius-ministry-nexus/pull/32
- የሙሉ የትግበራ ሁኔታ: V13_IMPLEMENTATION_STATUS.md
