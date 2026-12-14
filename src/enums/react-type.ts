export enum ReactType {
  love = "love",
  haha = "haha",
  egg = "egg",
  wow = "wow",
  sad = "sad",
  angry = "angry",
}

export type ReactCountField =
  | "loveCount"
  | "hahaCount"
  | "eggCount"
  | "wowCount"
  | "sadCount"
  | "angryCount";

export const reactCountFieldMap: Record<ReactType, ReactCountField> = {
  [ReactType.love]: "loveCount",
  [ReactType.haha]: "hahaCount",
  [ReactType.egg]: "eggCount",
  [ReactType.wow]: "wowCount",
  [ReactType.sad]: "sadCount",
  [ReactType.angry]: "angryCount",
};

export const isValidReactType = (value: unknown): value is ReactType =>
  typeof value === "string" &&
  Object.values(ReactType).includes(value as ReactType);

export default ReactType;
