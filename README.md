# Rugshan's Portfolio

The source for [rugshan.dev](https://rugshan.dev), built with Astro and plain CSS.

## 🚀 Features

- **Redacted case studies**: Client names are covered, and opening a bar shows what can be shared
- **Interactive**: A migration demo, a savings calculator and a console on every page
- **Responsive Design**: Works perfectly on all devices
- **Themes**: Dark by default, with a light theme and three highlighter colours
- **SEO Optimized**: Meta tags, sitemap, and structured data
- **Fast Performance**: Static site generation for optimal speed

## 🛠️ Development

### Prerequisites

- Node.js 24 (the version CI uses)
- npm or yarn

### Local Development

1. **Clone the repository**:
   ```bash
   git clone https://github.com/rugshan/rugshan.github.io.git
   cd rugshan.github.io
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Start development server**:
   ```bash
   npm run dev
   ```

4. **Open your browser**:
   Navigate to `http://localhost:4321`

### Build for Production

```bash
npm run build
```

### Preview Production Build

```bash
npm run preview
```

## 🌐 Deployment

This site is automatically deployed to GitHub Pages using GitHub Actions.

### Manual Deployment

1. **Build the site**:
   ```bash
   npm run build
   ```

2. **Deploy to GitHub Pages**:
   - Push your changes to the `main` branch
   - GitHub Actions will automatically build and deploy the site
   - Your site will be available at `https://rugshan.github.io`

### GitHub Pages Configuration

- **Source**: GitHub Actions
- **Branch**: main
- **Domain**: rugshan.github.io

## 📁 Project Structure

```
src/
├── assets/         # Images Astro optimizes
├── components/     # Page sections and interactive parts
├── layouts/        # Page layout
├── pages/          # Home page and 404
├── scripts/        # Theme and redaction behaviour
└── styles/         # design.css (the design system) and base.css
```

## 🎨 Customization

- **Colours, fonts and spacing**: `src/styles/design.css`
- **Content**: the section components in `src/components/`

## 📝 License

This project is open source and available under the [MIT License](LICENSE.txt).

## 🤝 Contributing

Feel free to submit issues and enhancement requests!