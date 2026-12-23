const NAMESPACE = 'urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#';

const PROPERTIES = {
	DocumentFileName: ['factur-x.xml', 'Name of the embedded XML invoice file'],
	DocumentType: ['INVOICE', 'Type of the hybrid document'],
	Version: ['1.0', 'Version of the XML invoice schema'],
	ConformanceLevel: ['EN 16931', 'Conformance level of the XML invoice']
};

// PDF/A only allows metadata outside its own schemas when the file describes them itself
const SCHEMA =
	'<rdf:li rdf:parseType="Resource"><pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema>' +
	`<pdfaSchema:namespaceURI>${NAMESPACE}</pdfaSchema:namespaceURI><pdfaSchema:prefix>fx</pdfaSchema:prefix>` +
	'<pdfaSchema:property><rdf:Seq>' +
	Object.entries(PROPERTIES)
		.map(
			([name, [, description]]) =>
				`<rdf:li rdf:parseType="Resource"><pdfaProperty:name>${name}</pdfaProperty:name>` +
				'<pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category>' +
				`<pdfaProperty:description>${description}</pdfaProperty:description></rdf:li>`
		)
		.join('') +
	'</rdf:Seq></pdfaSchema:property></rdf:li>';

const DESCRIPTION =
	`<rdf:Description rdf:about="" xmlns:fx="${NAMESPACE}">` +
	Object.entries(PROPERTIES)
		.map(([name, [value]]) => `<fx:${name}>${value}</fx:${name}>`)
		.join('') +
	'</rdf:Description>';

function only(text: string, pattern: RegExp): RegExpExecArray {
	const [match, ...others] = text.matchAll(pattern);
	if (!match || others.length)
		throw new Error(`Typst's PDF looks different than expected: ${pattern}`);
	return match;
}

function insert(text: string, at: string, added: string): string {
	const parts = text.split(at);
	if (parts.length !== 2) throw new Error(`Typst's PDF metadata looks different: ${at}`);
	return parts.join(added);
}

/**
 * Marks a PDF/A-3 set by Typst as ZUGFeRD. Typst attaches the XML itself but cannot write the
 * metadata that announces it, so the metadata object is replaced the way PDF provides for edits:
 * a new version of it appended to the unchanged file (ISO 32000-1, 7.5.6). Throws when a Typst
 * update writes its PDFs differently, rather than let a broken invoice out.
 */
export function markAsZugferd(pdf: Uint8Array): Uint8Array {
	const source = Buffer.from(pdf);
	const text = source.toString('latin1');
	const metadata = only(
		text,
		/(\d+) 0 obj\s*<<\/Length (\d+)\/Type\/Metadata\/Subtype\/XML>>\s*stream\r?\n/g
	);
	const trailer = only(text, /trailer\s*<<([\s\S]*?)>>\s*startxref\s+(\d+)\s+%%EOF/g);
	const start = metadata.index + metadata[0].length;
	const old = source.subarray(start, start + Number(metadata[2])).toString('utf8');
	const schemas = '<pdfaExtension:schemas><rdf:Bag>';
	const xmp = Buffer.from(
		insert(insert(old, schemas, schemas + SCHEMA), '</rdf:RDF>', `${DESCRIPTION}</rdf:RDF>`)
	);

	const id = metadata[1];
	const object = Buffer.concat([
		Buffer.from(`${id} 0 obj\n<</Length ${xmp.length}/Type/Metadata/Subtype/XML>>\nstream\n`),
		xmp,
		Buffer.from('\nendstream\nendobj\n')
	]);
	const offset = source.length + 1;
	const xref =
		`xref\n${id} 1\n${String(offset).padStart(10, '0')} 00000 n \n` +
		`trailer\n<<${trailer[1]}/Prev ${trailer[2]}>>\nstartxref\n${offset + object.length}\n%%EOF\n`;
	return new Uint8Array(Buffer.concat([source, Buffer.from('\n'), object, Buffer.from(xref)]));
}
