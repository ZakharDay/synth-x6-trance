import { PureComponent } from 'react'

// Патч не запустился: что в нём не так

type Props = { message: string }

export default class PatchError extends PureComponent<Props> {
  render() {
    return <pre className="PatchError">{this.props.message}</pre>
  }
}
