const express = require('express');
const cors = require('cors');

const app = express();
const port = 4000;

app.use(cors());
app.use(express.json());

// Serve the widget files statically to avoid file:// microphone permission loops
const path = require('path');
app.use(express.static(path.join(__dirname, '../widget')));

// Expose Capabilities Endpoint
app.get('/api/agent/capabilities', (req, res) => {
  res.json({
    business_type: "ecommerce",
    tools: [
      {
        name: "search_products",
        description: "Search for products based on name, category, color, or price.",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string", description: "Search term" },
            color: { type: "string", description: "Color filter" },
            max_price: { type: "number", description: "Maximum price filter" }
          }
        }
      },
      {
        name: "add_to_cart",
        description: "Add a product to the user's cart.",
        parameters: {
          type: "object",
          properties: {
            product_id: { type: "string" },
            quantity: { type: "number" }
          },
          required: ["product_id", "quantity"]
        }
      }
    ],
    tool_mappings: {
      search_products: "/api/products/search",
      add_to_cart: "/api/cart/add"
    }
  });
});

// Mock Products Database
const products = [
  { id: "p1", name: "Black Hoodie", color: "black", price: 35, category: "clothing" },
  { id: "p2", name: "Red T-Shirt", color: "red", price: 15, category: "clothing" },
  { id: "p3", name: "Black Jeans", color: "black", price: 45, category: "clothing" },
  { id: "p4", name: "White Sneakers", color: "white", price: 60, category: "shoes" }
];

// Mock API endpoints
app.post('/api/products/search', (req, res) => {
  console.log("Client API called: search_products", req.body);
  const { query, color, max_price } = req.body;
  
  let results = products;
  
  if (color) {
    results = results.filter(p => p.color.toLowerCase() === color.toLowerCase());
  }
  if (max_price) {
    results = results.filter(p => p.price <= max_price);
  }
  if (query) {
    results = results.filter(p => p.name.toLowerCase().includes(query.toLowerCase()));
  }

  res.json({ success: true, results });
});

app.post('/api/cart/add', (req, res) => {
  console.log("Client API called: add_to_cart", req.body);
  const { product_id, quantity } = req.body;
  res.json({ success: true, message: `Added ${quantity} of product ${product_id} to cart.` });
});

app.listen(port, () => {
  console.log(`Mock Client Site is running on http://localhost:${port}`);
  console.log(`Capabilities URL: http://localhost:${port}/api/agent/capabilities`);
});
