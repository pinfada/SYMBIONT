const path = require('node:path');
const CopyPlugin = require('copy-webpack-plugin');
const { manifestCopyPattern } = require('./scripts/build-manifest');

module.exports = (env) => ({
  mode: 'production',
  devtool: false,
  entry: {
    background: './src/field/background.ts',
    'content/index': './src/field/content.ts',
    popup: './src/field/popup.ts',
  },
  output: { path: path.resolve(__dirname, 'dist'), filename: '[name].js', clean: true },
  resolve: { extensions: ['.ts', '.js'] },
  module: {
    rules: [{
      test: /\.ts$/,
      loader: 'ts-loader',
      options: {
        onlyCompileBundledFiles: true,
        compilerOptions: { declaration: false, declarationMap: false, sourceMap: false },
      },
    }],
  },
  plugins: [new CopyPlugin({ patterns: [
    manifestCopyPattern(env),
    { from: 'src/field/popup.html', to: 'popup.html' },
    { from: 'src/field/popup.css', to: 'popup.css' },
    { from: 'public/assets/icons/icon{16,32,48,128}.png', to: 'assets/icons/[name][ext]' },
  ] })],
});
