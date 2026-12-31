import { Component, type ReactNode } from 'react'

export class ViewBoundary extends Component<{home:()=>void,children:ReactNode}> {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    if(!this.state.failed)return this.props.children
    return <section role="alert">
      <h1>This screen could not open</h1>
      <p>Check your connection and reload the app, or return to your dashboard.</p>
      <button onClick={()=>location.reload()}>Reload</button>
      <button onClick={this.props.home}>Dashboard</button>
    </section>
  }
}
