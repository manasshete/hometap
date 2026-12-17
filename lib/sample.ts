const field = (tag: string, value: string) => tag + String(value.length).padStart(2, "0") + value;

function crc16(value: string) {
  let crc = 0xffff;
  for (const character of value) {
    crc ^= character.charCodeAt(0) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = ((crc << 1) ^ ((crc & 0x8000) ? 0x1021 : 0)) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

const payload = field("00", "01") + field("01", "11")
  + field("26", field("00", "br.gov.bcb.pix") + field("01", "checkout@example.invalid"))
  + field("52", "0000") + field("53", "986") + field("54", "25.00")
  + field("58", "BR") + field("59", "Mercado Aurora") + field("60", "SAO PAULO")
  + field("62", field("05", "***")) + "6304";

export const sampleQr = payload + crc16(payload);

export const terms = {
  recipient: "Mercado Aurora",
  location: "São Paulo, Brazil",
  amountMinor: 2500,
  currency: "BRL",
  debit: "4.62",
  fee: "0.12",
} as const;
