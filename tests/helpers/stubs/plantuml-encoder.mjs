export default { encode: (source) => Buffer.from(String(source)).toString('base64url') };
