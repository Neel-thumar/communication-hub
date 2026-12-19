// aws4fetch's types name the DOM fetch types; Node has the same globals but
// @types/node doesn't declare these two aliases.
type HeadersInit = ConstructorParameters<typeof Headers>[0];
type BodyInit = NonNullable<ConstructorParameters<typeof Response>[0]>;
