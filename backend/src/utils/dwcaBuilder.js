// ============================================================
// FFDB - Shared Darwin Core Archive (DwCA) Builder
// Produces a GBIF-compliant DwCA ZIP Buffer:
//   - meta.xml, eml.xml
//   - taxa.txt (Core: dwc:Taxon)
//   - vernacularname.txt (Extension: gbif:VernacularName, en & bn)
//   - distribution.txt (Extension: gbif:Distribution, BD + IUCN)
//   - multimedia.txt (Extension: gbif:Multimedia)
// ============================================================

const { createZipBuffer } = require('./zipBuilder');

function csvEscape(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers, rows) {
  const headerLine = headers.map(csvEscape).join(',');
  const dataLines = rows.map((row) => headers.map((h) => csvEscape(row[h])).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

function buildDwcaZipBuffer(records, siteOrigin = 'https://ffdb.bd') {
  const cleanOrigin = String(siteOrigin || 'https://ffdb.bd').replace(/\/$/, '');
  const contactUrl = `${cleanOrigin}/contact`;
  const dateStr = new Date().toISOString().slice(0, 10);

  // 1. Core: Taxon
  const taxaHeaders = [
    'id',
    'taxonID',
    'scientificName',
    'scientificNameAuthorship',
    'kingdom',
    'phylum',
    'class',
    'order',
    'family',
    'genus',
    'taxonRank',
    'taxonomicStatus',
    'references',
    'modified',
  ];

  const taxaRows = records.map((s) => {
    const tid = s.public_id || s.scientific_name;
    const authorship = s.taxonomy?.taxonomic_authority
      ? `${s.taxonomy.taxonomic_authority}${s.taxonomy.authority_year ? `, ${s.taxonomy.authority_year}` : ''}`
      : '';
    return {
      id: tid,
      taxonID: s.public_id ? `${cleanOrigin}/species/${s.public_id}` : '',
      scientificName: s.scientific_name,
      scientificNameAuthorship: authorship,
      kingdom: s.taxonomy?.kingdom || (s.category === 'flora' ? 'Plantae' : 'Animalia'),
      phylum: s.taxonomy?.phylum || '',
      class: s.taxonomy?.class || '',
      order: s.taxonomy?.order || '',
      family: s.taxonomy?.family || '',
      genus: s.taxonomy?.genus || '',
      taxonRank: 'species',
      taxonomicStatus: 'accepted',
      references: s.public_id ? `${cleanOrigin}/species/${s.public_id}` : '',
      modified: s.updated_at ? new Date(s.updated_at).toISOString() : '',
    };
  });

  // 2. Extension: VernacularName (English & Bangla)
  const vernacularHeaders = ['coreid', 'vernacularName', 'language'];
  const vernacularRows = [];
  for (const s of records) {
    const tid = s.public_id || s.scientific_name;
    if (s.english_name) {
      vernacularRows.push({ coreid: tid, vernacularName: s.english_name, language: 'en' });
    }
    if (s.bengali_name) {
      vernacularRows.push({ coreid: tid, vernacularName: s.bengali_name, language: 'bn' });
    }
  }

  // 3. Extension: Distribution (Bangladesh + Establishment Means + IUCN Threat Status)
  const distHeaders = ['coreid', 'countryCode', 'establishmentMeans', 'threatStatus'];
  const distRows = records.map((s) => ({
    coreid: s.public_id || s.scientific_name,
    countryCode: 'BD',
    establishmentMeans: s.origin || '',
    threatStatus: s.conservation_status || '',
  }));

  // 4. Extension: Multimedia (Images, Audio, Video)
  const mediaHeaders = ['coreid', 'identifier', 'type', 'creator', 'sex', 'license'];
  const mediaRows = [];
  for (const s of records) {
    const tid = s.public_id || s.scientific_name;
    for (const img of (s.images || [])) {
      if (!img.image_url) continue;
      const url = img.image_url.startsWith('/') ? `${cleanOrigin}${img.image_url}` : img.image_url;
      mediaRows.push({
        coreid: tid,
        identifier: url,
        type: 'StillImage',
        creator: img.image_credit || '',
        sex: img.sex || '',
        license: 'https://creativecommons.org/licenses/by/4.0/',
      });
    }
    if (s.audio_url) {
      const audioUrl = s.audio_url.startsWith('/') ? `${cleanOrigin}${s.audio_url}` : s.audio_url;
      mediaRows.push({
        coreid: tid,
        identifier: audioUrl,
        type: 'Sound',
        creator: s.audio_credit || '',
        sex: '',
        license: 'https://creativecommons.org/licenses/by/4.0/',
      });
    }
    if (s.video_url) {
      const videoUrl = s.video_url.startsWith('/') ? `${cleanOrigin}${s.video_url}` : s.video_url;
      mediaRows.push({
        coreid: tid,
        identifier: videoUrl,
        type: 'MovingImage',
        creator: '',
        sex: '',
        license: 'https://creativecommons.org/licenses/by/4.0/',
      });
    }
  }

  const metaXml = `<?xml version="1.0" encoding="UTF-8"?>
<archive xmlns="http://rs.tdwg.org/dwc/text/" metadata="eml.xml">
  <core encoding="UTF-8" fieldsTerminatedBy="," linesTerminatedBy="\\r\\n" fieldsEnclosedBy="&quot;" ignoreHeaderLines="1" rowType="http://rs.tdwg.org/dwc/terms/Taxon">
    <files><location>taxa.txt</location></files>
    <id index="0" />
    <field index="1" term="http://rs.tdwg.org/dwc/terms/taxonID" />
    <field index="2" term="http://rs.tdwg.org/dwc/terms/scientificName" />
    <field index="3" term="http://rs.tdwg.org/dwc/terms/scientificNameAuthorship" />
    <field index="4" term="http://rs.tdwg.org/dwc/terms/kingdom" />
    <field index="5" term="http://rs.tdwg.org/dwc/terms/phylum" />
    <field index="6" term="http://rs.tdwg.org/dwc/terms/class" />
    <field index="7" term="http://rs.tdwg.org/dwc/terms/order" />
    <field index="8" term="http://rs.tdwg.org/dwc/terms/family" />
    <field index="9" term="http://rs.tdwg.org/dwc/terms/genus" />
    <field index="10" term="http://rs.tdwg.org/dwc/terms/taxonRank" />
    <field index="11" term="http://rs.tdwg.org/dwc/terms/taxonomicStatus" />
    <field index="12" term="http://purl.org/dc/terms/references" />
    <field index="13" term="http://purl.org/dc/terms/modified" />
  </core>
  <extension encoding="UTF-8" fieldsTerminatedBy="," linesTerminatedBy="\\r\\n" fieldsEnclosedBy="&quot;" ignoreHeaderLines="1" rowType="http://rs.gbif.org/terms/1.0/VernacularName">
    <files><location>vernacularname.txt</location></files>
    <coreid index="0" />
    <field index="1" term="http://rs.tdwg.org/dwc/terms/vernacularName" />
    <field index="2" term="http://purl.org/dc/terms/language" />
  </extension>
  <extension encoding="UTF-8" fieldsTerminatedBy="," linesTerminatedBy="\\r\\n" fieldsEnclosedBy="&quot;" ignoreHeaderLines="1" rowType="http://rs.gbif.org/terms/1.0/Distribution">
    <files><location>distribution.txt</location></files>
    <coreid index="0" />
    <field index="1" term="http://rs.tdwg.org/dwc/terms/countryCode" />
    <field index="2" term="http://rs.tdwg.org/dwc/terms/establishmentMeans" />
    <field index="3" term="http://rs.tdwg.org/dwc/terms/threatStatus" />
  </extension>
  <extension encoding="UTF-8" fieldsTerminatedBy="," linesTerminatedBy="\\r\\n" fieldsEnclosedBy="&quot;" ignoreHeaderLines="1" rowType="http://rs.gbif.org/terms/1.0/Multimedia">
    <files><location>multimedia.txt</location></files>
    <coreid index="0" />
    <field index="1" term="http://purl.org/dc/terms/identifier" />
    <field index="2" term="http://purl.org/dc/terms/type" />
    <field index="3" term="http://purl.org/dc/terms/creator" />
    <field index="4" term="http://rs.tdwg.org/dwc/terms/sex" />
    <field index="5" term="http://purl.org/dc/terms/license" />
  </extension>
</archive>
`;

  const emlXml = `<?xml version="1.0" encoding="UTF-8"?>
<eml:eml xmlns:eml="https://eml.ecoinformatics.org/eml-2.2.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="https://eml.ecoinformatics.org/eml-2.2.0 https://rs.gbif.org/schema/eml-gbif-profile/1.3/eml.xsd"
         packageId="ffdb-bd-${dateStr}"
         system="${cleanOrigin}"
         xml:lang="en">
  <dataset>
    <title xml:lang="en">Flora and Fauna Database of Bangladesh (FFDB)</title>
    <creator>
      <organizationName>Flora and Fauna Database of Bangladesh (FFDB)</organizationName>
      <onlineUrl>${contactUrl}</onlineUrl>
    </creator>
    <metadataProvider>
      <organizationName>Flora and Fauna Database of Bangladesh (FFDB)</organizationName>
      <onlineUrl>${contactUrl}</onlineUrl>
    </metadataProvider>
    <pubDate>${dateStr}</pubDate>
    <language>en</language>
    <abstract>
      <para>Curated bilingual (English and Bangla) biodiversity catalog of flora and fauna documented in Bangladesh, including taxonomic hierarchies, Global and Bangladesh National IUCN conservation assessments, and multimedia records.</para>
    </abstract>
    <intellectualRights>
      <para>This work is licensed under a <ulink url="https://creativecommons.org/licenses/by/4.0/legalcode"><citetitle>Creative Commons Attribution (CC-BY 4.0) 4.0 International</citetitle></ulink>.</para>
    </intellectualRights>
    <licensed>
      <licenseName>Creative Commons Attribution 4.0 International</licenseName>
      <url>https://creativecommons.org/licenses/by/4.0/legalcode</url>
    </licensed>
    <coverage>
      <geographicCoverage>
        <geographicDescription>Bangladesh</geographicDescription>
        <boundingCoordinates>
          <westBoundingCoordinate>88.01</westBoundingCoordinate>
          <eastBoundingCoordinate>92.67</eastBoundingCoordinate>
          <northBoundingCoordinate>26.64</northBoundingCoordinate>
          <southBoundingCoordinate>20.74</southBoundingCoordinate>
        </boundingCoordinates>
      </geographicCoverage>
    </coverage>
    <contact>
      <organizationName>Flora and Fauna Database of Bangladesh (FFDB)</organizationName>
      <onlineUrl>${contactUrl}</onlineUrl>
    </contact>
  </dataset>
</eml:eml>
`;

  return createZipBuffer([
    { name: 'meta.xml', content: metaXml },
    { name: 'eml.xml', content: emlXml },
    { name: 'taxa.txt', content: toCsv(taxaHeaders, taxaRows) },
    { name: 'vernacularname.txt', content: toCsv(vernacularHeaders, vernacularRows) },
    { name: 'distribution.txt', content: toCsv(distHeaders, distRows) },
    { name: 'multimedia.txt', content: toCsv(mediaHeaders, mediaRows) },
  ]);
}

module.exports = { buildDwcaZipBuffer };
