/** English (and any future language) must have exactly the Arabic keys, each a string. */
export type Translation<T> = { [K in keyof T]: string };
