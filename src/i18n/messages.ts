import type { ru } from './ru';

export const LANGUAGES = ['ru', 'en'] as const;

export type Language = (typeof LANGUAGES)[number];

export type MessageKey = keyof typeof ru;

export type Messages = Readonly<Record<MessageKey, string>>;

type Placeholders<Template extends string> =
  Template extends `${string}{${infer Name}}${infer Rest}` ? Name | Placeholders<Rest> : never;

export type MessageParams<Key extends MessageKey> = Record<
  Placeholders<(typeof ru)[Key]>,
  string | number
>;

export type TranslateArgs<Key extends MessageKey> =
  Placeholders<(typeof ru)[Key]> extends never ? [] : [params: MessageParams<Key>];

export const isLanguage = (value: unknown): value is Language =>
  LANGUAGES.includes(value as Language);

export type PlainMessageKey = {
  [Key in MessageKey]: TranslateArgs<Key> extends [] ? Key : never;
}[MessageKey];
