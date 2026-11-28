/** @format */

export interface HumanNameOptions {
 prefix?: string;
 suffix?: string;
}
export interface ContactPoint {
 system: "phone" | "email";
 value: string;
 use: string;
}
