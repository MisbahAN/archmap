export default {
  input: './openapi.json',
  output: './src/client',
  plugins: [{ name: '@hey-api/client-axios' }],
}
