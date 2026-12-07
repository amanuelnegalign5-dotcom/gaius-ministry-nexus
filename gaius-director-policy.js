// Central director hierarchy and country-boundary rules shared by API layers.
const clean = value => String(value ?? '').trim();
const normalized = value => clean(value).toLowerCase().replace(/[._-]+/g,' ').replace(/\s+/g,' ');

const COUNTRY_ALIASES = new Map([
  ['ethiopia','ET'],['ethiopian','ET'],['et','ET'],['የኢትዮጵያ','ET'],['ኢትዮጵያ','ET'],
  ['brazil','BR'],['br','BR'],['burkina faso','BF'],['bf','BF'],
  ['ghana','GH'],['gh','GH']
]);

export const isMainDirector = user => user?.role === 'international_director';
export const isNationalDirector = user => user?.role === 'country_director';
export const isDirectorAccount = user => isMainDirector(user) || isNationalDirector(user);

export function countryCode(value){
  const raw=clean(value);
  if(!raw)return '';
  const key=normalized(raw);
  return COUNTRY_ALIASES.get(key) || (/^[a-z]{2}$/i.test(raw)?raw.toUpperCase():raw.toUpperCase());
}

export function isEthiopia(value){
  return countryCode(value)==='ET';
}

export function userCountry(user){
  const explicit=user?.address?.country || user?.country || user?.countryCode;
  if(explicit)return countryCode(explicit);
  // Legacy HQ and center accounts were registered before country metadata existed.
  // International staff with no country assignment must not be silently classified as Ethiopia.
  if(user?.role==='international_staff')return '';
  return 'ET';
}

export function isEthiopianUser(user){
  const code=userCountry(user);
  return code==='ET';
}

export function isEthiopianUserInDb(user,db){
  if(user?.center){
    const center=findCenterRecord(db,user.center);
    if(center)return centerCountry(center)==='ET';
  }
  return isEthiopianUser(user);
}

function centerMatches(record,key){
  if(!record||!key)return false;
  return [record.id,record.name,record.data?.name,
    [record.direction,record.name].filter(Boolean).join(' — '),
    [record.data?.direction,record.data?.name].filter(Boolean).join(' — ')
  ].some(value=>value!=null&&clean(value)===clean(key));
}

export function findCenterRecord(db,key){
  if(!db||!key)return null;
  const v11=(db.all?.('v11_records')||[]).find(r=>r.kind==='centers'&&centerMatches(r,key));
  if(v11)return v11;
  return (db.all?.('governance_records')||[]).find(r=>r.kind==='center'&&centerMatches(r,key))||null;
}

export function centerCountry(center){
  const value=center?.data?.country || center?.country ||
    center?.data?.address?.country || center?.address?.country ||
    center?.data?.countryCode || center?.countryCode;
  return value ? countryCode(value) : 'ET'; // Legacy centers predate the country field.
}

export function recordCountry(record,db){
  if(record?.scopeType==='country'&&record?.scopeId)return countryCode(record.scopeId);
  const explicit=record?.data?.country || record?.country ||
    record?.data?.address?.country || record?.address?.country ||
    record?.data?.countryCode || record?.countryCode;
  if(explicit)return countryCode(explicit);
  if(record?.region==='international'||record?.data?.region==='international')return 'INTL';
  const centerRef=record?.scopeType==='center'?record.scopeId:
    record?.center||record?.data?.center||record?.centerName||record?.data?.centerName;
  if(centerRef){
    const center=findCenterRecord(db,centerRef);
    if(center)return centerCountry(center);
  }
  if(record?.kind==='centers')return 'ET';
  return '';
}

export function isRecordInNationalScope(user,record,db){
  if(!isNationalDirector(user))return true;
  if(record?.scopeType==='personal')return record.ownerId===user.id;
  const country=recordCountry(record,db);
  if(country)return country==='ET';
  if(record?.submitterRole==='international_staff')return false;
  if(normalized(record?.department)==='international' ||
     normalized(record?.departmentType)==='international')return false;
  return true; // Organization and HQ records without a country remain Ethiopia/HQ legacy records.
}

export function publicDirectorProfile(user){
  return {
    id:user?.id,
    name:user?.name || '',
    role:user?.role || '',
    department:user?.department || '',
    center:user?.center || ''
  };
}
