const path = require('path');
const CopyPlugin = require('copy-webpack-plugin');
const HtmlPlugin = require('html-webpack-plugin');
const { CleanWebpackPlugin } = require('clean-webpack-plugin');
const { merge } = require('webpack-merge');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const { manifestCopyPattern } = require('./scripts/build-manifest');

// `env` vient de `--env browser=firefox` ; défaut = chrome.
module.exports = (env) => ({
  mode: process.env.NODE_ENV || 'production',
  entry: {
    content: './src/content/index.ts',
    popup: './src/popup/index.tsx',
    offscreen: './src/background/offscreen-entry.ts'
  },
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name]/index.js',
    clean: false
  },
  resolve: {
    extensions: ['.ts', '.tsx', '.js', '.jsx'],
    modules: [
      path.resolve(__dirname, 'node_modules'),
      'node_modules'
    ],
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@core': path.resolve(__dirname, 'src/core'),
      '@background': path.resolve(__dirname, 'src/background'),
      '@content': path.resolve(__dirname, 'src/content'),
      '@popup': path.resolve(__dirname, 'src/popup'),
      '@generative': path.resolve(__dirname, 'src/generative'),
      '@behavioral': path.resolve(__dirname, 'src/behavioral'),
      '@types': path.resolve(__dirname, 'src/types'),
      '@shaders': path.resolve(__dirname, 'src/shaders'),
      '@shared': path.resolve(__dirname, 'src/shared')
    }
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: 'ts-loader',
        exclude: /node_modules/
      },
      {
        // [\/\\] : sous Windows les chemins de ressources utilisent des
        // antislashs — avec /popup\/index\.css$/ la règle ne matchait jamais
        // et dist/popup/index.css n'était pas émis (404 dans le popup).
        test: /popup[\/\\]index\.css$/,
        use: [
          MiniCssExtractPlugin.loader,
          'css-loader',
          'postcss-loader'
        ]
      },
      {
        test: /(?<!popup[\/\\]index)\.css$/,
        use: [
          'style-loader',
          'css-loader',
          'postcss-loader'
        ]
      },
      {
        test: /\.(vert|frag|glsl)$/,
        type: 'asset/source'
      },
      {
        test: /\.(png|jpg|jpeg|gif|svg|ico)$/,
        type: 'asset/resource',
        generator: {
          filename: 'assets/images/[name][ext]'
        }
      },
      {
        test: /\.(woff2?|ttf|eot)$/,
        type: 'asset/resource',
        generator: {
          filename: 'assets/fonts/[name][ext]'
        }
      }
    ]
  },
  performance: {
    hints: 'warning',
    maxEntrypointSize: 300000, // 300 KiB pour popup
    maxAssetSize: 250000
  },
  plugins: [
    new MiniCssExtractPlugin({
      filename: '[name]/index.css'
    }),
    new HtmlPlugin({
      template: './src/popup/popup-sub.html',
      filename: 'popup/index.html',
      chunks: [],
      inject: false
    }),
    new HtmlPlugin({
      template: './src/popup/popup-root.html',
      filename: 'popup.html',
      chunks: [],
      inject: false
    }),
    new CopyPlugin({
      patterns: [
        manifestCopyPattern(env),
        { from: 'public/offscreen.html', to: 'offscreen.html' },
        // { from: 'src/assets', to: 'assets', noErrorOnMissing: true },
      ]
    })
  ]
})