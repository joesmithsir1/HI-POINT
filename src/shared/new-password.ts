const PASSWORD_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PASSWORD_GROUPS = 4;
const PASSWORD_GROUP_LENGTH = 4;

export function generatePassword(): string {
  const groups: string[] = [];
  for (let group = 0; group < PASSWORD_GROUPS; group += 1) {
    let text = '';
    while (text.length < PASSWORD_GROUP_LENGTH) {
      const byte = crypto.getRandomValues(new Uint8Array(1))[0]!;
      if (byte < 248) text += PASSWORD_ALPHABET[byte % PASSWORD_ALPHABET.length];
    }
    groups.push(text);
  }
  return groups.join('-');
}
