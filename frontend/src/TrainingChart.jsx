import React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
export default function TrainingChart({ data }) {
  return <ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 10, right: 4, bottom: 0, left: -20 }}><CartesianGrid vertical={false} stroke="#293029" strokeDasharray="3 5"/><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "#829080", fontSize: 11 }}/><YAxis axisLine={false} tickLine={false} tick={{ fill: "#829080", fontSize: 10 }} unit="k"/><Tooltip cursor={{ fill: "#ffffff08" }} contentStyle={{ background: "#1c241d", border: "1px solid #354235", borderRadius: 10, color: "#f0f4e9" }} formatter={(value) => [`${value} km`, "Distance"]}/><Bar dataKey="km" fill="#b8e96b" radius={[5, 5, 1, 1]} maxBarSize={34}/></BarChart></ResponsiveContainer>;
}
