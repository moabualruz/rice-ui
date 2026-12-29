/** The person stopped the request or started another one. A deadline is not this: then the answer really is missing. */
export class Interrupted extends Error {}
