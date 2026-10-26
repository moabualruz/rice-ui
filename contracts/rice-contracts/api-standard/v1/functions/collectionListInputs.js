const methods = ['get', 'put', 'post', 'delete', 'head', 'options', 'patch', 'trace'];
const forbiddenSchemaKeys = ['allOf', 'anyOf', 'const', 'enum', 'format', 'if', 'not', 'oneOf', 'pattern'];
const definitions = {
  page_size: (schema) => schema.type === 'integer' && schema.minimum === 0 && schema.default === 50 && schema['x-rice-effective-maximum'] === 200 && !['maximum', 'exclusiveMaximum', 'exclusiveMinimum', 'multipleOf', ...forbiddenSchemaKeys].some((key) => key in schema),
  page_token: (schema) => schema.type === 'string' && schema.maxLength === 4096 && schema.default === '' && ![...forbiddenSchemaKeys].some((key) => key in schema) && !(schema.minLength > 0),
  filter: (schema) => schema.type === 'string' && schema.maxLength === 4096 && !(schema.minLength > 4096) && ![...forbiddenSchemaKeys].some((key) => key in schema),
  order_by: (schema) => schema.type === 'string' && schema.maxLength === 512 && !(schema.minLength > 512) && ![...forbiddenSchemaKeys].some((key) => key in schema),
};

export default function collectionListInputs(pathItem, _options, { path }) {
  if (!pathItem || typeof pathItem !== 'object') return;
  const results = [];
  for (const method of methods) {
    const operation = pathItem[method];
    if (operation?.['x-rice-operation-class'] !== 'collection-read') continue;
    const parameters = new Map();
    const inherited = Array.isArray(pathItem.parameters) ? pathItem.parameters : [];
    const local = Array.isArray(operation.parameters) ? operation.parameters : [];
    for (const parameter of [...inherited, ...local]) {
      if (parameter && typeof parameter === 'object' && typeof parameter.name === 'string' && typeof parameter.in === 'string') {
        parameters.set(`${parameter.name}\0${parameter.in}`, parameter);
      }
    }
    for (const [name, validSchema] of Object.entries(definitions)) {
      const parameter = parameters.get(`${name}\0query`);
      const schema = parameter?.schema;
      if (!parameter || parameter.required === true || !schema || typeof schema !== 'object' || !validSchema(schema)) {
        results.push({
          message: `Collection operation ${method.toUpperCase()} needs a valid ${name} query parameter in its effective Path Item and Operation parameters.`,
          path: [...path, method, 'parameters'],
        });
      }
    }
  }
  return results;
}
