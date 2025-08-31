// src/App.js
import React from 'react';
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import MapView from './components/MapView';
import CompoundView from './components/CompoundView';
import FloorView from './components/FloorView';
import BuildingView from './components/BuildingView';
const App = () => {
  return (
<Router>
  <Routes>
    <Route path="/" element={<MapView />} />
    <Route path="/compound" element={<CompoundView />} />
    <Route path="/building" element={<BuildingView />} />
    <Route path="/floor" element={<FloorView />} />
  </Routes>
</Router>
  );
};

export default App;
